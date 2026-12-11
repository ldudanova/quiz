import { createClient } from '@supabase/supabase-js';

/** npm run demo: вместо Supabase отвечает dev/demoServer.ts */
export const DEMO = import.meta.env.MODE === 'demo';

export const supabase = DEMO
  ? null
  : createClient(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY);

export const demoHost = {
  get: () => localStorage.getItem('quiz:demoHost') === '1',
  set: (on: boolean) => (on ? localStorage.setItem('quiz:demoHost', '1') : localStorage.removeItem('quiz:demoHost')),
};

const OFFLINE = 'Нет связи. Проверь интернет';

async function call(fn: string, args: Record<string, unknown>): Promise<{ data: unknown; error: string | null }> {
  if (!supabase) {
    const res = await fetch(`/demo-api/${fn}`, {
      method: 'POST',
      headers: demoHost.get() ? { 'x-demo-host': '1' } : {},
      body: JSON.stringify(args),
    });
    const data = await res.json();
    return res.ok ? { data, error: null } : { data: null, error: data.message };
  }
  const { data, error, status } = await supabase.rpc(fn, args);
  // status 0 — запрос не дошёл до сервера
  return { data, error: error && (status === 0 ? OFFLINE : error.message) };
}

/** Вызов функции базы. Ошибки — с понятным текстом, его можно показывать */
export async function rpc<T = void>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
  const result = await call(fn, args).catch(() => ({ data: null, error: OFFLINE }));
  if (result.error) throw new Error(result.error);
  return result.data as T;
}

export const errorText = (e: unknown) => (e instanceof Error ? e.message : String(e));
