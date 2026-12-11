import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { RatingSnapshot } from '../lib/types';
import { rankBy } from '../lib/rating';
import { points } from '../lib/format';

const MEDALS = ['🥇', '🥈', '🥉'];
const reduceMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * Рейтинг плашками с вкладками «Все» и по блокам.
 * Плашки стоят друг над другом по абсолютным координатам: при смене вкладки
 * каждая бежит на своё новое место, поднимающиеся обгоняют опускающихся сбоку.
 */
export default function RatingBoard({ snapshot, meId, big = false }: { snapshot: RatingSnapshot; meId?: string; big?: boolean }) {
  const [block, setBlock] = useState<number | null>(null);
  const ranked = useMemo(() => rankBy(snapshot.rows, block), [snapshot.rows, block]);
  const pos = new Map(ranked.map((r, i) => [r.playerId, i]));
  // Порядок в DOM не меняется, двигаются только координаты: так анимация не теряет элементы
  const stable = [...snapshot.rows].sort((a, b) => a.playerId.localeCompare(b.playerId));

  const step = big ? 92 : 64;
  const nodes = useRef(new Map<string, HTMLLIElement>());
  const lastY = useRef<Map<string, number> | null>(null);

  useLayoutEffect(() => {
    const prev = lastY.current;
    const next = new Map(ranked.map((r, i) => [r.playerId, i * step]));
    lastY.current = next;
    if (reduceMotion()) return;
    const total = ranked.length;
    ranked.forEach((r, i) => {
      const el = nodes.current.get(r.playerId);
      if (!el) return;
      const y = next.get(r.playerId)!;
      if (!prev) {
        // Первое появление: снизу вверх, последнее место первым, победитель — в конце
        el.animate(
          [{ transform: `translateY(${y + 40}px)`, opacity: 0 }, { transform: `translateY(${y}px)`, opacity: 1 }],
          { duration: 500, delay: (total - 1 - i) * 180, easing: 'cubic-bezier(.2,.8,.3,1)', fill: 'backwards' },
        );
        return;
      }
      const from = prev.get(r.playerId);
      if (from === undefined || from === y) return;
      const up = y < from;
      const side = (up ? 1 : -1) * Math.min(48, 14 + Math.abs(y - from) / 6);
      el.style.zIndex = up ? '2' : '1';
      el.animate(
        [
          { transform: `translateY(${from}px)` },
          { transform: `translate(${side}px, ${(from + y) / 2}px) scale(${up ? 1.06 : 0.97}) rotate(${up ? 1.5 : -1.5}deg)`, offset: 0.5 },
          { transform: `translateY(${y}px)` },
        ],
        { duration: 850, delay: i * 40, easing: 'cubic-bezier(.45,0,.25,1)', fill: 'backwards' },
      ).onfinish = () => { el.style.zIndex = ''; };
    });
  }, [ranked, step]);

  const tabs: [number | null, string][] = [[null, 'Все'], ...snapshot.blocks.map((b): [number, string] => [b.index, b.title])];
  const caption = block === null ? 'Сумма за все блоки' : `Баллы за блок «${snapshot.blocks.find((b) => b.index === block)?.title}»`;

  return (
    <div>
      {snapshot.blocks.length > 0 && (
        <div className="no-scrollbar -mx-1 mb-2 flex gap-2 overflow-x-auto px-1 pb-2" role="tablist" aria-label="Рейтинг по блокам">
          {tabs.map(([key, label]) => (
            <button
              key={key ?? 'all'} role="tab" aria-selected={block === key} onClick={() => setBlock(key)}
              className={`shrink-0 rounded-full border px-4 py-2 font-medium whitespace-nowrap transition-colors ${big ? 'text-xl' : 'text-sm'} ${
                block === key ? 'border-navy bg-navy text-white' : 'border-navy/25 bg-white'}`}
            >
              {label}
            </button>
          ))}
        </div>
      )}
      <p className={`mb-3 text-navy/60 ${big ? 'text-lg' : 'text-sm'}`}>{caption}</p>
      <ol className="relative" style={{ height: ranked.length * step }} aria-label={caption}>
        {stable.map((row) => {
          const i = pos.get(row.playerId)!;
          const r = ranked[i];
          const me = r.playerId === meId;
          return (
            <li
              key={r.playerId}
              ref={(el) => { if (el) nodes.current.set(r.playerId, el); else nodes.current.delete(r.playerId); }}
              className={`absolute inset-x-0 top-0 flex items-center gap-3 rounded-2xl border px-3 shadow-sm ${
                big ? 'h-20 text-3xl' : 'h-14 text-lg'} ${
                me ? 'border-gold bg-[#fbf1d2] font-semibold' : r.place <= 3 && r.score > 0 ? 'border-gold/50 bg-white' : 'border-navy/10 bg-white'}`}
              style={{ transform: `translateY(${i * step}px)` }}
              aria-label={`${r.place} место: ${r.name}, ${points(r.score)}`}
            >
              <span className="w-[1.8em] shrink-0 text-center tabular-nums" aria-hidden>
                {r.score > 0 ? (MEDALS[r.place - 1] ?? r.place) : r.place}
              </span>
              <span aria-hidden>{r.avatar}</span>
              <span className="min-w-0 flex-1 truncate" aria-hidden>{r.name}{me && ' (Я)'}</span>
              <span key={block ?? 'all'} className="score-pop shrink-0 font-semibold tabular-nums" aria-hidden>{r.score}</span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
