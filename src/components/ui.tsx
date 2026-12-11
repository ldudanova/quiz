import { useEffect, useState, type ReactNode } from 'react';

const base = 'rounded-xl px-4 py-3 font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-40';
export const primaryBtn = `${base} bg-navy text-white hover:bg-navy/90`;
export const goldBtn = `${base} bg-gold text-navy hover:brightness-95`;
export const secondaryBtn = `${base} border border-navy/25 bg-white hover:bg-navy/5`;
export const inputCls = 'w-full rounded-xl border border-navy/30 bg-white px-4 py-3 text-lg';
export const card = 'rounded-2xl border border-gold/40 bg-white p-4 sm:p-5';

export function ErrorText({ children }: { children: ReactNode }) {
  return children ? <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-red-800">{children}</p> : null;
}

/** Опасное действие: первое нажатие спрашивает, второе выполняет */
export function ConfirmButton({ ask, onConfirm, className, children }: {
  ask: string; onConfirm: () => void; className: string; children: ReactNode;
}) {
  const [asking, setAsking] = useState(false);
  useEffect(() => {
    if (!asking) return;
    const timer = setTimeout(() => setAsking(false), 4000);
    return () => clearTimeout(timer);
  }, [asking]);
  return (
    <button
      className={asking ? className.replace(/bg-\S+|border-\S+|text-navy\S*/g, '') + ' bg-red-700 text-white' : className}
      onClick={() => { if (asking) onConfirm(); setAsking(!asking); }}
    >
      {asking ? ask : children}
    </button>
  );
}

export function Timer({ msLeft, totalMs }: { msLeft: number; totalMs: number }) {
  const seconds = Math.ceil(msLeft / 1000);
  const hurry = seconds <= 10;
  return (
    <div role="timer" aria-label={`Осталось ${seconds} секунд`}>
      <p className={`text-center text-5xl font-semibold tabular-nums ${hurry ? 'text-red-700' : ''}`}>
        {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')}
      </p>
      <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-navy/10">
        <div
          className={`h-full rounded-full transition-[width] duration-200 ease-linear ${hurry ? 'bg-red-700' : 'bg-gold'}`}
          style={{ width: `${Math.min(100, (msLeft / totalMs) * 100)}%` }}
        />
      </div>
    </div>
  );
}
