import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { errorText, rpc } from '../lib/api';
import { letter } from '../lib/grade';
import type { PublicQuestion, Vals } from '../lib/types';
import { ErrorText, inputCls, primaryBtn } from '../components/ui';

const isFilled = (v: Vals[number]) => v !== null && String(v).trim() !== '';

function emptyVals(q: PublicQuestion): Vals {
  if (q.kind === 'choice') return [null];
  if (q.kind === 'match') return (q.left ?? []).map(() => null);
  return (q.fieldLabels ?? ['']).map(() => '');
}

interface Props {
  question: PublicQuestion;
  token: string;
  open: boolean;
  savedVals: Vals | null;
  final: boolean;
  onSent: () => Promise<void>;
}

export default function AnswerCard({ question: q, token, open, savedVals, final, onSent }: Props) {
  const [vals, setVals] = useState<Vals>(() => savedVals ?? emptyVals(q));
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const unsaved = useRef<Vals | null>(null); // изменения, которых ещё нет на сервере
  const queue = useRef<Promise<unknown>>(Promise.resolve()); // запросы строго по очереди

  const send = useCallback((v: Vals, isFinal: boolean) => {
    const attempt = async () => {
      for (let tries = 1; ; tries++) {
        try {
          return await rpc<boolean>('quiz_answer', { p_token: token, p_question: q.id, p_vals: v, p_final: isFinal });
        } catch (e) {
          if (tries === 4) throw e;
          await new Promise((r) => setTimeout(r, 500));
        }
      }
    };
    const result = queue.current.then(attempt, attempt);
    queue.current = result.catch(() => undefined);
    return result;
  }, [token, q.id]);

  const saveDraft = useCallback(() => {
    if (!unsaved.current) return;
    const v = unsaved.current;
    unsaved.current = null;
    // Не дошло — попробуем со следующим изменением или при закрытии вопроса
    send(v, false).catch(() => { unsaved.current ??= v; });
  }, [send]);

  // Черновик уходит сам: сразу, когда время вышло, иначе после паузы в наборе
  useEffect(() => {
    const timer = setTimeout(saveDraft, open ? 400 : 0);
    return () => clearTimeout(timer);
  }, [vals, open, saveDraft]);
  // Ведущий переключил вопрос — досылаем то, что не успело уйти
  useEffect(() => saveDraft, [saveDraft]);

  function change(i: number, value: Vals[number]) {
    const next = vals.map((v, j) => {
      if (j === i) return value;
      // В сопоставлении цифра используется один раз: забираем её у другой буквы
      return q.kind === 'match' && v === value ? null : v;
    });
    unsaved.current = next;
    setVals(next);
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setSending(true);
    setError('');
    unsaved.current = null;
    try {
      await send(vals, true);
      await onSent();
    } catch (err) {
      unsaved.current = vals;
      setError(errorText(err));
    }
    setSending(false);
  }

  if (final || !open) {
    // После перезагрузки страницы или отправки верим серверу, а не полям на экране
    const shown = final && savedVals ? savedVals : vals;
    const answered = shown.some(isFilled);
    return (
      <div className={`my-auto rounded-2xl px-5 py-8 text-center ${answered ? 'bg-mint' : 'bg-navy/5'}`}>
        <h2 className="text-2xl">{answered ? 'Ответ принят ✓' : 'Время вышло'}</h2>
        {answered
          ? <p className="mt-3 text-lg break-words">{describe(q, shown)}</p>
          : <p className="mt-2 text-navy/70">В этот раз без ответа. Впереди следующий вопрос!</p>}
      </div>
    );
  }

  const ready = q.kind === 'match' ? vals.every(isFilled) : vals.some(isFilled);
  return (
    <form onSubmit={submit} className="flex flex-1 flex-col gap-4">
      {q.kind === 'choice' && (
        <div className="space-y-3">
          {q.options?.map((option, i) => (
            <button
              key={i} type="button" aria-pressed={vals[0] === i} onClick={() => change(0, i)}
              className={`flex w-full items-center gap-3 rounded-2xl border-2 px-4 py-4 text-left text-lg ${
                vals[0] === i ? 'border-gold bg-gold/25 font-semibold' : 'border-navy/15 bg-white'}`}
            >
              <span className="grid size-9 shrink-0 place-items-center rounded-full bg-gold font-semibold">{letter(i)}</span>
              {option}
            </button>
          ))}
        </div>
      )}
      {q.kind === 'match' && (
        <div className="space-y-3">
          {q.left?.map((left, i) => (
            <div key={i} role="group" aria-label={left} className="flex items-center gap-2 rounded-2xl border border-navy/15 bg-white p-2.5">
              <span className="grid min-w-11 place-items-center px-1 text-xl font-semibold">{left}</span>
              <div className="grid flex-1 auto-cols-fr grid-flow-col gap-2">
                {q.right?.map((right, j) => (
                  <button
                    key={j} type="button" aria-pressed={vals[i] === j} onClick={() => change(i, vals[i] === j ? null : j)}
                    className={`min-h-12 rounded-xl border-2 text-lg ${
                      vals[i] === j ? 'border-gold bg-gold/25 font-semibold' : 'border-navy/15'}`}
                  >
                    {right}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
      {q.kind === 'text' && vals.map((v, i) => (
        <label key={i} className="block">
          <span className="mb-1.5 block font-medium">{q.fieldLabels?.[i] || 'Твой ответ'}</span>
          <input
            className={inputCls} value={String(v ?? '')} onChange={(e) => change(i, e.target.value)}
            maxLength={150} autoComplete="off" enterKeyHint="send"
          />
        </label>
      ))}
      <ErrorText>{error}</ErrorText>
      <button className={`${primaryBtn} w-full py-4 text-lg`} disabled={!ready || sending}>
        {sending ? 'Отправляем…' : 'Отправить'}
      </button>
      <p className="text-center text-sm text-navy/70">После отправки изменить ответ нельзя</p>
    </form>
  );
}

function describe(q: PublicQuestion, vals: Vals): string {
  if (q.kind === 'choice') return `${letter(vals[0] as number)}. ${q.options?.[vals[0] as number] ?? ''}`;
  if (q.kind === 'match') return (q.left ?? []).map((l, i) => `${l} — ${q.right?.[vals[i] as number] ?? '?'}`).join(', ');
  return vals.map((v) => String(v ?? '').trim() || '—').join(' / ');
}
