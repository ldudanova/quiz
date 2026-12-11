import type { RatingRow } from '../lib/types';
import { points } from '../lib/format';

const MEDALS = ['🥇', '🥈', '🥉'];

export default function RatingTable({ rows, meId, big = false }: { rows: RatingRow[]; meId?: string; big?: boolean }) {
  return (
    <ol className="space-y-2">
      {rows.map((r) => (
        <li
          key={r.playerId}
          className={`flex items-center gap-3 rounded-xl border px-3 ${big ? 'py-4 text-3xl' : 'py-2.5 text-lg'} ${
            r.playerId === meId ? 'border-gold bg-gold/20 font-semibold' : 'border-navy/10 bg-white'}`}
        >
          <span className="w-[1.8em] shrink-0 text-center tabular-nums" aria-label={`${r.place} место`}>
            {MEDALS[r.place - 1] ?? r.place}
          </span>
          <span aria-hidden>{r.avatar}</span>
          <span className="min-w-0 flex-1 break-words">{r.name}{r.playerId === meId && ' (Я)'}</span>
          <span className="shrink-0 tabular-nums">{points(r.total)}</span>
        </li>
      ))}
    </ol>
  );
}
