import { useCallback } from 'react';
import { useParams } from 'react-router-dom';
import { QRCodeSVG } from 'qrcode.react';
import { rpc } from '../lib/api';
import { joinUrl } from '../lib/format';
import type { LobbyState } from '../lib/types';
import { useLive } from '../lib/useLive';
import RatingBoard from '../components/RatingBoard';
import Confetti from '../components/Confetti';
import { readSnapshot } from '../lib/rating';

/** Страница для общего экрана: QR-код для входа, а когда ведущий откроет — рейтинг */
export default function ScreenPage() {
  const { code = '' } = useParams();
  const load = useCallback(() => rpc<LobbyState | null>('quiz_lobby', { p_code: code }), [code]);
  const { data: s, error } = useLive(load);

  if (!s) return <p className="p-8 text-center">{s === null ? 'Квиз не найден' : error || 'Загрузка…'}</p>;
  const rating = readSnapshot(s.rating);
  return (
    <main className="mx-auto flex min-h-dvh max-w-4xl flex-col justify-center gap-8 p-8">
      {rating?.final && <Confetti />}
      <h1 className="text-center text-5xl text-balance">{rating?.final ? '🎉 Квиз завершён!' : rating ? 'Рейтинг' : s.title}</h1>
      {rating ? <RatingBoard snapshot={rating} big /> : (
        <div className="flex flex-wrap items-center justify-center gap-10">
          <div className="rounded-3xl border border-gold/40 bg-white p-6 text-center">
            <QRCodeSVG value={joinUrl(code)} size={280} title="QR-код для входа" />
            <p className="mt-4 text-lg">Код игры</p>
            <p className="text-4xl font-semibold tracking-widest">{code}</p>
          </div>
          <ul className="min-w-56 space-y-3 text-3xl">
            {s.players.map((p) => <li key={p.name}>{p.avatar} {p.name}</li>)}
            {s.players.length === 0 && <li className="text-navy/60">Ждём участников…</li>}
          </ul>
        </div>
      )}
    </main>
  );
}
