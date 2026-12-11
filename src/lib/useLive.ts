import { useCallback, useEffect, useRef, useState } from 'react';

interface Live<T> {
  data: T | undefined;
  error: string;
  /** Часы сервера минус часы этого устройства, мс: таймер у всех одинаковый, даже если часы на телефоне врут */
  clockOffset: number;
}

/** Опрашивает сервер раз в секунду. refresh() — спросить сразу, например после нажатия кнопки */
export function useLive<T>(load: () => Promise<T>, everyMs = 1000) {
  const [live, setLive] = useState<Live<T>>({ data: undefined, error: '', clockOffset: 0 });
  const seq = useRef({ sent: 0, applied: 0 });
  const bestTrip = useRef(Infinity);

  const refresh = useCallback(async () => {
    const id = ++seq.current.sent;
    const start = Date.now();
    try {
      const data = await load();
      if (id < seq.current.applied) return; // пришёл ответ старее уже показанного
      seq.current.applied = id;
      const trip = Date.now() - start;
      const serverNow = (data as { now?: string } | null)?.now;
      // Точнее всего часы сверяет самый быстрый запрос
      const better = serverNow && trip <= bestTrip.current;
      if (better) bestTrip.current = trip;
      setLive((old) => ({
        data, error: '',
        clockOffset: better ? Date.parse(serverNow) - (start + trip / 2) : old.clockOffset,
      }));
    } catch (e) {
      // Старые данные оставляем на экране: связь обычно сразу возвращается
      setLive((old) => ({ ...old, error: (e as Error).message }));
    }
  }, [load]);

  useEffect(() => {
    let stopped = false;
    let timer = 0;
    const tick = async () => {
      await refresh();
      if (!stopped) timer = window.setTimeout(tick, everyMs);
    };
    void tick();
    // Телефон разблокировали — не ждём следующей секунды
    const onVisible = () => { if (!document.hidden) void refresh(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      stopped = true;
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [refresh, everyMs]);

  return { ...live, refresh };
}

/** Сколько миллисекунд осталось до closesAt (0, если время вышло или вопрос не открыт) */
export function useTimeLeft(closesAt: string | null | undefined, clockOffset: number): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 200);
    return () => clearInterval(timer);
  }, []);
  return closesAt ? Math.max(0, Date.parse(closesAt) - now - clockOffset) : 0;
}

/** Не даёт экрану телефона погаснуть во время игры (где браузер это умеет) */
export function useWakeLock() {
  useEffect(() => {
    let lock: WakeLockSentinel | undefined;
    const request = async () => {
      if (document.hidden) return;
      try {
        lock = await navigator.wakeLock?.request('screen');
      } catch {
        // режим энергосбережения — не страшно
      }
    };
    void request();
    document.addEventListener('visibilitychange', request);
    return () => {
      document.removeEventListener('visibilitychange', request);
      void lock?.release();
    };
  }, []);
}
