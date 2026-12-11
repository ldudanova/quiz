import { useEffect, useRef } from 'react';

const COLORS = ['#d4a520', '#f2c94c', '#1b2a4e', '#b03a2e', '#2e7d4f', '#7b4fa0', '#ffffff'];

/**
 * Хлопушки из двух нижних углов. Сменить `shot` — выстрелить ещё раз.
 * Кусочки создаются напрямую в DOM и удаляются, когда долетят.
 */
export default function Confetti({ shot = 0 }: { shot?: number }) {
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = box.current;
    if (!root || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const w = window.innerWidth, h = window.innerHeight;
    const count = Math.min(160, Math.round(w / 4));
    const pieces: HTMLElement[] = [];
    for (let n = 0; n < count; n++) {
      const left = n % 2 === 0;
      const el = document.createElement('i');
      const size = 6 + Math.random() * 8;
      el.style.cssText = `position:absolute;left:${left ? 0 : w}px;top:${h}px;width:${size}px;height:${size * (0.4 + Math.random())}px;` +
        `background:${COLORS[n % COLORS.length]};border-radius:${Math.random() < 0.3 ? '50%' : '2px'}`;
      root.appendChild(el);
      pieces.push(el);
      // Вылет вверх и к середине, потом падение с кувырками
      const dx = (left ? 1 : -1) * (w * (0.15 + Math.random() * 0.55));
      const peak = -h * (0.45 + Math.random() * 0.5);
      const spin = (Math.random() - 0.5) * 1440;
      el.animate(
        [
          { transform: 'translate(0,0) rotate(0)', opacity: 1 },
          { transform: `translate(${dx * 0.7}px,${peak}px) rotate(${spin / 2}deg)`, opacity: 1, offset: 0.35, easing: 'ease-in' },
          { transform: `translate(${dx + (Math.random() - 0.5) * 120}px,${40}px) rotate(${spin}deg)`, opacity: 0.9 },
        ],
        { duration: 2600 + Math.random() * 1600, delay: Math.random() * 250, easing: 'cubic-bezier(.15,.7,.3,1)', fill: 'both' },
      );
    }
    const timer = setTimeout(() => pieces.forEach((p) => p.remove()), 4800);
    return () => { clearTimeout(timer); pieces.forEach((p) => p.remove()); };
  }, [shot]);

  return <div ref={box} aria-hidden className="pointer-events-none fixed inset-0 z-50 overflow-hidden" />;
}
