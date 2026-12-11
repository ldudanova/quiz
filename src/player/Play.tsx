import { useCallback, useEffect, useState } from 'react';
import { rpc } from '../lib/api';
import type { PlayerState } from '../lib/types';
import { useLive, useTimeLeft, useWakeLock } from '../lib/useLive';
import RatingBoard from '../components/RatingBoard';
import Confetti from '../components/Confetti';
import { readSnapshot } from '../lib/rating';
import { plural } from '../lib/format';
import type { RatingSnapshot } from '../lib/types';
import { Timer } from '../components/ui';
import AnswerCard from './AnswerCard';

export default function Play({ token, onLost }: { token: string; onLost: () => void }) {
  const load = useCallback(() => rpc<PlayerState | null>('quiz_me', { p_token: token }), [token]);
  const { data: s, error, clockOffset, refresh } = useLive(load);
  const msLeft = useTimeLeft(s?.closesAt, clockOffset);
  useWakeLock();

  const lost = s === null;
  useEffect(() => { if (lost) onLost(); }, [lost, onLost]);

  if (!s) return <p className="p-8 text-center">{error || 'Загрузка…'}</p>;
  const q = s.question;
  const rating = readSnapshot(s.rating);

  return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col p-4">
      <header className="flex items-center gap-2 border-b border-gold/40 pb-3">
        <span className="text-2xl" aria-hidden>{s.me.avatar}</span>
        <span className="min-w-0 flex-1 truncate font-semibold">{s.me.name}</span>
        {error && <span role="status" className="text-sm text-red-700">Нет связи…</span>}
      </header>

      <main className="flex flex-1 flex-col py-5">
        {rating?.final ? (
          <Finale rating={rating} meId={s.me.id} />
        ) : rating ? (
          <>
            <h1 className="mb-4 text-center text-3xl">Рейтинг</h1>
            <RatingBoard snapshot={rating} meId={s.me.id} />
          </>
        ) : !q ? (
          <Center emoji="✨" title="Ты в игре!">Ждём, когда ведущий начнёт</Center>
        ) : (
          <>
            <p className="text-center text-gold-dark">{q.blockTitle}</p>
            <h1 className="mb-4 text-center text-3xl">Вопрос {q.number} <span className="text-navy/50">из {q.blockCount}</span></h1>
            {!s.opensAt || !s.closesAt ? (
              <Center emoji="👀" title="Приготовься">Слушай вопрос и смотри на экран</Center>
            ) : (
              <>
                {msLeft > 0 && (
                  <div className="mb-5">
                    <Timer msLeft={msLeft} totalMs={Date.parse(s.closesAt) - Date.parse(s.opensAt)} />
                  </div>
                )}
                <AnswerCard
                  key={q.id} question={q} token={token} open={msLeft > 0}
                  savedVals={s.vals} final={s.final} onSent={refresh}
                />
              </>
            )}
          </>
        )}
      </main>
    </div>
  );
}

function Center({ emoji, title, children }: { emoji: string; title: string; children: string }) {
  return (
    <div className="m-auto py-10 text-center">
      <p className="mb-4 text-6xl" aria-hidden>{emoji}</p>
      <h2 className="text-2xl">{title}</h2>
      <p className="mt-2 text-navy/70">{children}</p>
    </div>
  );
}

/** Квиз завершён: хлопушка, твоё место и итоговый рейтинг */
function Finale({ rating, meId }: { rating: RatingSnapshot; meId: string }) {
  const [shot, setShot] = useState(0);
  const mine = rating.rows.find((r) => r.playerId === meId);
  return (
    <>
      <Confetti shot={shot} />
      <div className="mb-5 text-center">
        <button
          className="text-6xl transition-transform active:scale-90" onClick={() => setShot((n) => n + 1)}
          aria-label="Ещё конфетти"
        >
          🎉
        </button>
        <h1 className="mt-2 text-3xl">Квиз завершён!</h1>
        {mine && <p className="mt-1 text-lg">Ты на {mine.place} месте, {plural(mine.total, 'балл', 'балла', 'баллов')}</p>}
      </div>
      <RatingBoard snapshot={rating} meId={meId} />
      <p className="mt-6 text-center text-navy/60">Спасибо за игру!</p>
    </>
  );
}
