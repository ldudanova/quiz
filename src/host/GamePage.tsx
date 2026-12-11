import { useCallback, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { errorText, rpc } from '../lib/api';
import { computeRating, pendingGroups } from '../lib/grade';
import type { HostState } from '../lib/types';
import { buildSnapshot, readSnapshot, snapshotSignature } from '../lib/rating';
import Confetti from '../components/Confetti';
import { useLive, useTimeLeft, useWakeLock } from '../lib/useLive';
import { ErrorText, goldBtn, secondaryBtn } from '../components/ui';
import PlayersPanel from './PlayersPanel';
import QuestionPanel from './QuestionPanel';
import QuestionsPanel from './QuestionsPanel';
import RatingPanel from './RatingPanel';
import ReviewList from './ReviewList';

export type Act = (fn: string, args?: Record<string, unknown>) => Promise<boolean>;
type Tab = 'game' | 'review' | 'rating' | 'players' | 'questions';

export default function GamePage() {
  const { id = '' } = useParams();
  const load = useCallback(() => rpc<HostState>('quiz_host', { p_quiz: id }), [id]);
  const { data: s, error: loadError, clockOffset, refresh } = useLive(load);
  const currentRound = s?.current ? s.rounds[s.current] : undefined;
  const msLeft = useTimeLeft(currentRound?.closesAt, clockOffset);
  const [tab, setTab] = useState<Tab>('game');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useWakeLock();

  const isOpen = msLeft > 0;
  const openId = isOpen ? s?.current : null;
  const rating = useMemo(() => (s ? computeRating(s) : []), [s]);
  const pending = useMemo(() => (s ? pendingGroups(s, (q) => q === openId) : []), [s, openId]);

  const act: Act = async (fn, args = {}) => {
    setBusy(true);
    setError('');
    try {
      await rpc(fn, { p_quiz: id, ...args });
      await refresh();
      return true;
    } catch (e) {
      setError(errorText(e));
      return false;
    } finally {
      setBusy(false);
    }
  };

  const shown = readSnapshot(s?.rating);
  /** Открыть участникам рейтинг; final — с итогами и конфетти */
  const publish = (final: boolean) => act('quiz_set_rating', { p_rating: buildSnapshot(s!.content, s!.rounds, rating, final) });

  if (!s) return loadError ? <ErrorText>{loadError}</ErrorText> : <p>Загрузка…</p>;

  const tabs: [Tab, string][] = [
    ['game', 'Игра'],
    ['review', pending.length ? `🟡 Проверить: ${pending.length}` : 'Проверить'],
    ['rating', 'Рейтинг'],
    ['players', `Участники: ${s.players.length}`],
    ['questions', 'Вопросы'],
  ];

  return (
    <main className="space-y-4">
      <h1 className="text-2xl">{s.title}</h1>
      <nav className="flex flex-wrap gap-2">
        {tabs.map(([key, label]) => (
          <button
            key={key} aria-pressed={tab === key} onClick={() => setTab(key)}
            className={`rounded-full border px-3.5 py-2 text-sm font-medium ${
              tab === key ? 'border-navy bg-navy text-white'
                : key === 'review' && pending.length ? 'border-gold bg-gold/30' : 'border-navy/25 bg-white'}`}
          >
            {label}
          </button>
        ))}
      </nav>
      <ErrorText>{error || loadError}</ErrorText>

      {shown?.final && <Confetti />}
      {shown && (
        <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-gold/25 p-4">
          <p className="min-w-40 flex-1 font-semibold">
            {shown.final ? '🎉 Квиз завершён: участники видят итоги' : 'Участники сейчас видят рейтинг'}
          </p>
          {snapshotSignature(shown) !== snapshotSignature(buildSnapshot(s.content, s.rounds, rating, shown.final)) && (
            <button className={goldBtn} disabled={busy} onClick={() => publish(shown.final)}>Обновить</button>
          )}
          <button className={secondaryBtn} disabled={busy} onClick={() => act('quiz_set_rating', { p_rating: null })}>Скрыть</button>
        </div>
      )}

      {tab === 'game' && <QuestionPanel s={s} msLeft={msLeft} busy={busy} act={act} goToRating={() => setTab('rating')} />}
      {tab === 'review' && (
        pending.length
          ? <ReviewList groups={pending} players={s.players} busy={busy} act={act} showPrompt />
          : <p>Всё проверено 🎉 Сюда попадают тексты, которые не совпали с правильным ответом.</p>
      )}
      {tab === 'rating' && (
        <RatingPanel s={s} rating={rating} shown={shown} pending={pending.length} isOpen={isOpen} busy={busy} publish={publish} goToReview={() => setTab('review')} />
      )}
      {tab === 'players' && <PlayersPanel s={s} busy={busy} act={act} />}
      {tab === 'questions' && (
        <QuestionsPanel s={s} isOpen={isOpen} busy={busy} onPick={async (q) => { if (await act('quiz_show', { p_question: q })) setTab('game'); }} />
      )}
    </main>
  );
}
