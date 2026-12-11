import { correctAnswerText, secondsFor } from '../lib/grade';
import { plural, points } from '../lib/format';
import type { HostState } from '../lib/types';
import { card } from '../components/ui';

export default function QuestionsPanel({ s, isOpen, busy, onPick }: {
  s: HostState; isOpen: boolean; busy: boolean; onPick: (questionId: string) => void;
}) {
  return (
    <section className="space-y-3">
      <p>{isOpen ? 'Идёт приём ответов. Перейти к другому вопросу можно, когда время закончится.' : 'Нажми на вопрос, чтобы перейти к нему.'}</p>
      {s.content.blocks.map((b) => (
        <details key={b.title} className={card} open={b.questions.some((q) => q.id === s.current)}>
          <summary className="font-semibold">
            {b.title}{' '}
            <span className="font-normal text-navy/70">
              {plural(b.questions.length, 'вопрос', 'вопроса', 'вопросов')}, {points(b.points)}{b.speedBonus > 0 && `, +${b.speedBonus} первому`}
            </span>
          </summary>
          <ol className="mt-3 space-y-2">
            {b.questions.map((q, i) => (
              <li key={q.id}>
                <button
                  disabled={isOpen || busy} onClick={() => onPick(q.id)}
                  className={`w-full rounded-xl border p-3 text-left disabled:opacity-60 ${q.id === s.current ? 'border-gold bg-gold/20' : 'border-navy/10'}`}
                >
                  <span className="line-clamp-2">{i + 1}. {q.prompt}</span>
                  <span className="block text-sm text-navy/70">
                    {correctAnswerText(q)}, {secondsFor(b, q)} сек{s.rounds[q.id] && ', сыгран'}
                  </span>
                </button>
              </li>
            ))}
          </ol>
        </details>
      ))}
    </section>
  );
}
