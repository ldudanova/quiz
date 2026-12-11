import { useState } from 'react';
import { Link } from 'react-router-dom';
import { QRCodeSVG } from 'qrcode.react';
import { joinUrl } from '../lib/format';
import type { HostState } from '../lib/types';
import { card, ConfirmButton, secondaryBtn } from '../components/ui';
import type { Act } from './GamePage';

export default function PlayersPanel({ s, busy, act }: { s: HostState; busy: boolean; act: Act }) {
  const [copied, setCopied] = useState(false);
  const url = joinUrl(s.code);
  const small = 'rounded-lg px-2 py-2 text-sm underline disabled:opacity-40';
  return (
    <section className="space-y-4">
      <div className={`${card} flex flex-wrap items-center gap-5`}>
        <QRCodeSVG value={url} size={150} title="QR-код для входа" />
        <div className="min-w-48 flex-1 space-y-3">
          <p>Участники сканируют код или открывают ссылку. Код игры: <b className="tracking-widest">{s.code}</b></p>
          <button
            className={secondaryBtn}
            onClick={async () => { await navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 2000); }}
          >
            {copied ? 'Скопировано ✓' : 'Скопировать ссылку'}
          </button>
          <Link to={`/screen/${s.code}`} target="_blank" className="block underline">Страница для общего экрана</Link>
        </div>
      </div>
      <ul className={`${card} space-y-2`}>
        {s.players.length === 0 && <li>Пока никто не вошёл.</li>}
        {s.players.map((p) => (
          <li key={p.id} className="flex flex-wrap items-center gap-2">
            <span aria-hidden>{p.avatar}</span>
            <span className="min-w-32 flex-1">{p.name} {!p.online && <span className="text-sm text-red-700">не на связи</span>}</span>
            {p.canRejoin
              ? <span className="text-sm text-navy/70">Ждём: пусть войдёт под тем же именем</span>
              : <button className={small} disabled={busy} onClick={() => act('quiz_allow_rejoin', { p_player: p.id })}>Пустить заново</button>}
            <ConfirmButton className={small} ask="Удалить с баллами?" onConfirm={() => act('quiz_kick', { p_player: p.id })}>Удалить</ConfirmButton>
          </li>
        ))}
      </ul>
      <div className={`${card} space-y-3`}>
        <h2 className="text-xl">Сыграть с начала</h2>
        <p>Удалит участников, ответы и баллы. Нужно после пробной игры. Вопросы останутся.</p>
        <ConfirmButton className={secondaryBtn} ask="Точно стереть игру?" onConfirm={() => act('quiz_reset')}>Сбросить игру</ConfirmButton>
      </div>
    </section>
  );
}
