import { useCallback, useState, type ChangeEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { errorText, rpc } from '../lib/api';
import { plural } from '../lib/format';
import type { QuizListItem } from '../lib/types';
import { useLive } from '../lib/useLive';
import { parseQuizFile } from '../lib/validate';
import { card, ConfirmButton, ErrorText, primaryBtn } from '../components/ui';

export default function HomePage() {
  const navigate = useNavigate();
  const load = useCallback(() => rpc<QuizListItem[]>('quiz_list'), []);
  const { data: quizzes, error: loadError, refresh } = useLive(load, 10_000);
  const [error, setError] = useState('');

  async function upload(e: ChangeEvent<HTMLInputElement>) {
    const input = e.target;
    const file = input.files?.[0];
    if (!file) return;
    setError('');
    try {
      const { title, content } = parseQuizFile(await file.text());
      navigate(`/host/${await rpc<string>('quiz_create', { p_title: title, p_content: content })}`);
    } catch (err) {
      setError(errorText(err));
      input.value = ''; // чтобы тот же файл можно было выбрать ещё раз после исправления
    }
  }

  async function remove(id: string) {
    try {
      await rpc('quiz_delete', { p_quiz: id });
      await refresh();
    } catch (err) {
      setError(errorText(err));
    }
  }

  return (
    <main className="space-y-4">
      <h1 className="text-3xl">Мои квизы</h1>
      <ErrorText>{error || loadError}</ErrorText>
      {quizzes?.length === 0 && <p>Здесь пока пусто. Загрузи файл с вопросами, чтобы начать.</p>}
      <ul className="space-y-3">
        {quizzes?.map((q) => (
          <li key={q.id} className={`${card} flex flex-wrap items-center gap-3`}>
            <Link to={`/host/${q.id}`} className="min-w-48 flex-1">
              <span className="block text-xl font-semibold underline decoration-gold underline-offset-4">{q.title}</span>
              <span className="text-navy/70">
                {plural(q.blocks, 'блок', 'блока', 'блоков')}, {plural(q.questions, 'вопрос', 'вопроса', 'вопросов')}
                {q.players > 0 && `, ${plural(q.players, 'участник', 'участника', 'участников')}`}
              </span>
            </Link>
            <ConfirmButton
              className="rounded-lg px-3 py-2 text-sm text-navy/70 underline" ask="Точно удалить?"
              onConfirm={() => remove(q.id)}
            >
              Удалить
            </ConfirmButton>
          </li>
        ))}
      </ul>
      <label className={`${primaryBtn} inline-block cursor-pointer focus-within:outline-3 focus-within:outline-gold`}>
        Загрузить квиз из файла
        <input type="file" accept=".json,application/json" className="sr-only" onChange={upload} />
      </label>
    </main>
  );
}
