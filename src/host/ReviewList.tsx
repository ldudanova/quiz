import type { AnswerGroup } from '../lib/grade';
import type { HostPlayer } from '../lib/types';
import { card } from '../components/ui';
import type { Act } from './GamePage';

interface Props {
  groups: AnswerGroup[];
  players: HostPlayer[];
  busy: boolean;
  act: Act;
  /** Показывать вопрос и правильный ответ у каждого (в общем списке спорных) */
  showPrompt?: boolean;
}

/** Ответы текстом: спорные сверху, но изменить можно решение по любому */
export default function ReviewList({ groups, players, busy, act, showPrompt }: Props) {
  const toCheck = groups.filter((g) => g.grade.verdict === 'check');
  const decided = groups.filter((g) => g.grade.verdict !== 'check');
  const names = (g: AnswerGroup) => players.filter((p) => g.playerIds.includes(p.id)).map((p) => `${p.avatar} ${p.name}`).join(', ');

  const row = (g: AnswerGroup) => {
    const { question: q, field, grade } = g;
    const rule = (verdict: boolean) => act('quiz_rule', { p_question: q.id, p_field: field, p_key: g.key, p_verdict: verdict });
    const mark = (on: boolean) => `size-12 shrink-0 rounded-xl border-2 text-xl font-bold disabled:opacity-40 ${
      on ? 'border-navy bg-navy text-white' : 'border-navy/25 bg-white'}`;
    return (
      <li key={`${q.id}#${field}#${g.key}`} className="flex items-center gap-3 border-t border-navy/10 pt-3 first:border-0 first:pt-0">
        <div className="min-w-0 flex-1">
          {showPrompt && <p className="line-clamp-2 text-sm text-navy/70">{q.prompt}</p>}
          {(showPrompt || q.fields.length > 1) && (
            <p className="text-sm">{q.fields[field].label && `${q.fields[field].label}: `}правильно «{q.fields[field].accept[0]}»</p>
          )}
          <p className="text-lg font-semibold break-words">{g.text}</p>
          <p className="text-sm text-navy/70">
            {names(g)}
            {grade.reason === 'typo' && '. Засчитано с опечаткой'}
            {grade.reason === 'host' && '. Твоё решение'}
          </p>
        </div>
        <button aria-label="Засчитать" aria-pressed={grade.verdict === 'yes'} disabled={busy} className={mark(grade.verdict === 'yes')} onClick={() => rule(true)}>✓</button>
        <button aria-label="Не засчитывать" aria-pressed={grade.verdict === 'no'} disabled={busy} className={mark(grade.verdict === 'no')} onClick={() => rule(false)}>✗</button>
      </li>
    );
  };

  return (
    <>
      {toCheck.length > 0 && (
        <div className={`${card} space-y-3 border-2 border-gold`}>
          <h2 className="text-xl">🟡 Проверь: {toCheck.length}</h2>
          <ul className="space-y-3">{toCheck.map(row)}</ul>
        </div>
      )}
      {decided.length > 0 && (
        <div className={`${card} space-y-3`}>
          <h2 className="text-xl">Проверено</h2>
          <ul className="space-y-3">{decided.map(row)}</ul>
        </div>
      )}
    </>
  );
}
