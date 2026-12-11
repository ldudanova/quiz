import { answerText, correctAnswerText, gradeAnswer, groupAnswers, secondsFor } from '../lib/grade';
import { plural } from '../lib/format';
import type { HostState } from '../lib/types';
import { card, goldBtn, primaryBtn, secondaryBtn, Timer } from '../components/ui';
import type { Act } from './GamePage';
import ReviewList from './ReviewList';

interface Props {
  s: HostState;
  msLeft: number;
  busy: boolean;
  act: Act;
  goToRating: () => void;
}

export default function QuestionPanel({ s, msLeft, busy, act, goToRating }: Props) {
  const all = s.content.blocks.flatMap((block) => block.questions.map((q, i) => ({ q, block, number: i + 1 })));
  const index = all.findIndex((x) => x.q.id === s.current);
  const next = all[index + 1];
  const showNext = () => act('quiz_show', { p_question: next.q.id });

  if (index < 0) {
    return (
      <section className={`${card} space-y-4`}>
        <p>Пусть все войдут по QR-коду (вкладка «Участники»). Вошли: {s.players.length}.</p>
        <button className={`${goldBtn} w-full text-lg`} disabled={busy} onClick={showNext}>Начать игру: вопрос 1</button>
      </section>
    );
  }

  const { q, block, number } = all[index];
  const round = s.rounds[q.id];
  const open = msLeft > 0;
  const answers = s.answers.filter((a) => a.questionId === q.id);
  const byPlayer = new Map(answers.map((a) => [a.playerId, a]));
  const sentCount = answers.filter((a) => a.final).length;
  const everyoneSent = s.players.length > 0 && sentCount === s.players.length;
  const lastInBlock = next?.block !== block;

  return (
    <section className="space-y-4">
      <div className={`${card} space-y-3`}>
        <p className="text-gold-dark">{block.title}</p>
        <h2 className="text-2xl">Вопрос {number} <span className="text-navy/50">из {block.questions.length}</span></h2>
        <p className="whitespace-pre-line">{q.prompt}</p>
        <p className="rounded-xl bg-mint px-4 py-3"><b>Ответ:</b> {correctAnswerText(q)}</p>
        {q.note && <p className="text-sm text-navy/70">{q.note}</p>}

        {!round && (
          <>
            <p className="text-navy/70">У участников «Приготовься». Прочитай вопрос и запусти таймер.</p>
            <button
              className={`${goldBtn} w-full py-4 text-xl`} disabled={busy}
              onClick={() => act('quiz_start', { p_question: q.id, p_seconds: secondsFor(block, q) })}
            >
              Старт: {secondsFor(block, q)} секунд
            </button>
          </>
        )}
        {round && open && (
          <>
            <Timer msLeft={msLeft} totalMs={Date.parse(round.closesAt) - Date.parse(round.opensAt)} />
            <div className="grid grid-cols-2 gap-3">
              <button className={secondaryBtn} disabled={busy} onClick={() => act('quiz_extend', { p_question: q.id, p_seconds: 15 })}>+15 секунд</button>
              <button className={everyoneSent ? goldBtn : secondaryBtn} disabled={busy} onClick={() => act('quiz_close', { p_question: q.id })}>
                {everyoneSent ? 'Все ответили, закрыть' : 'Закрыть сейчас'}
              </button>
            </div>
          </>
        )}
        {round && !open && (
          <>
            <p className="font-semibold">Приём ответов закрыт, можно листать слайд</p>
            {next
              ? <button className={`${primaryBtn} w-full text-lg`} disabled={busy} onClick={showNext}>
                  {lastInBlock ? `Следующий блок: ${next.block.title}` : `Вопрос ${next.number}`}
                </button>
              : <p className="text-lg">Это был последний вопрос 🎉</p>}
            <div className="grid grid-cols-2 gap-3">
              <button className={secondaryBtn} disabled={busy} onClick={() => act('quiz_extend', { p_question: q.id, p_seconds: 15 })}>Ещё 15 секунд</button>
              <button className={lastInBlock ? goldBtn : secondaryBtn} onClick={goToRating}>К рейтингу</button>
            </div>
          </>
        )}
      </div>

      {round && !open && q.kind === 'text' && answers.length > 0 && (
        <ReviewList groups={groupAnswers(q, answers, s.rulings)} players={s.players} busy={busy} act={act} />
      )}
      {round && (
        <div className={`${card} space-y-3`}>
          <h2 className="text-xl">{open ? `Отправили: ${sentCount} из ${s.players.length}` : 'Ответы'}</h2>
          <ul className="space-y-1.5">
            {s.players.map((p) => {
              const a = byPlayer.get(p.id);
              const grades = gradeAnswer(q, a?.vals, s.rulings);
              return (
                <li key={p.id} className="flex items-start gap-2">
                  <span aria-hidden>{p.avatar}</span>
                  <span className="w-28 shrink-0 truncate font-medium">{p.name}</span>
                  <span className="min-w-0 flex-1 break-words">
                    {open
                      ? a?.final ? 'отправлено ✓' : a ? 'отвечает…' : 'думает'
                      : a ? answerText(q, a.vals) : 'нет ответа'}
                  </span>
                  {!open && (
                    <span className="shrink-0">
                      {grades.map((g) => ({ yes: '✅', no: '❌', check: '🟡' })[g.verdict]).join('')}
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}
      <p className="text-center text-sm text-navy/70">
        Пройдено {Object.keys(s.rounds).length} из {plural(all.length, 'вопроса', 'вопросов', 'вопросов')}
      </p>
    </section>
  );
}
