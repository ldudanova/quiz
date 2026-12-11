import type { HostState, RatingRow, RatingSnapshot } from '../lib/types';
import { ConfirmButton, card, goldBtn, secondaryBtn } from '../components/ui';
import RatingBoard from '../components/RatingBoard';

interface Props {
  s: HostState;
  rating: RatingRow[];
  /** Что сейчас видят участники */
  shown: RatingSnapshot | null;
  pending: number;
  isOpen: boolean;
  busy: boolean;
  publish: (final: boolean) => void;
  goToReview: () => void;
}

export default function RatingPanel({ s, rating, shown, pending, isOpen, busy, publish, goToReview }: Props) {
  if (rating.length === 0) return <p>Участников пока нет.</p>;
  // Показываем только блоки, в которых уже были вопросы
  const blocks = s.content.blocks.map((b, i) => ({ ...b, i })).filter((b) => b.questions.some((q) => s.rounds[q.id]));
  return (
    <section className={`${card} space-y-4`}>
      <h2 className="text-xl">Счёт сейчас <span className="text-base text-navy/70">(видишь только ты)</span></h2>
      <div className="overflow-x-auto">
        <table className="w-full text-left">
          <thead className="align-bottom text-sm text-navy/70">
            <tr>
              <th className="pr-3 font-normal">Место</th><th className="pr-3 font-normal">Имя</th><th className="pr-3 font-normal">Всего</th>
              {blocks.map((b) => <th key={b.i} className="pr-3 font-normal">{b.title}</th>)}
            </tr>
          </thead>
          <tbody className="tabular-nums">
            {rating.map((r) => (
              <tr key={r.playerId} className="border-t border-navy/10">
                <td className="py-2 pr-3">{r.place}</td>
                <td className="py-2 pr-3 whitespace-nowrap">{r.avatar} {r.name}</td>
                <td className="py-2 pr-3 font-semibold">{r.total}</td>
                {blocks.map((b) => <td key={b.i} className="py-2 pr-3">{r.byBlock[b.i]}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {isOpen ? <p>Идёт приём ответов. Рейтинг можно показать, когда время закончится.</p> : (
        <>
          {pending > 0 && (
            <p className="rounded-xl bg-gold/25 px-4 py-3">
              Непроверенных ответов: {pending}. Пока они считаются неверными.{' '}
              <button className="font-semibold underline" onClick={goToReview}>Проверить</button>
            </p>
          )}
          {!shown && (
            <button className={`${pending ? secondaryBtn : goldBtn} w-full text-lg`} disabled={busy} onClick={() => publish(false)}>
              {pending ? 'Всё равно показать рейтинг' : 'Показать рейтинг участникам'}
            </button>
          )}
          {!shown?.final && (
            <ConfirmButton
              className={`${secondaryBtn} w-full text-lg`} ask="Точно? Участники увидят итоги и конфетти"
              onConfirm={() => publish(true)}
            >
              🎉 Завершить квиз
            </ConfirmButton>
          )}
        </>
      )}
      {shown && (
        <div className="border-t border-navy/10 pt-4">
          <h3 className="mb-3 text-lg font-semibold">Так видят участники</h3>
          <RatingBoard snapshot={shown} />
        </div>
      )}
    </section>
  );
}
