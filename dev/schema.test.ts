import type { PGlite } from '@electric-sql/pglite';
import { beforeEach, describe, expect, it } from 'vitest';
import type { HostState, PlayerState } from '../src/lib/types.ts';
import { createDb, DEMO_USER, rpc, schemaSql } from './db.ts';

const STRANGER = '00000000-0000-0000-0000-000000000002';
const content = { blocks: [{ title: 'Блок', points: 1, speedBonus: 0, questions: [
  { id: 'q1', kind: 'choice', prompt: 'СЕКРЕТ', note: 'СЕКРЕТ', options: ['раз', 'два'], correct: 1 },
  { id: 'q2', kind: 'text', prompt: 'СЕКРЕТ', fields: [{ label: 'Слово', accept: ['СЕКРЕТ'] }] },
  { id: 'q3', kind: 'match', prompt: 'СЕКРЕТ', left: ['А', 'Б'], right: ['1', '2'], pairs: [1, 0] },
] }] };

let db: PGlite, quiz: string, code: string;
const host = <T = unknown>(fn: string, args: Record<string, unknown> = {}) => rpc(db, fn, args, DEMO_USER) as Promise<T>;
const anon = <T = unknown>(fn: string, args: Record<string, unknown> = {}) => rpc(db, fn, args, null) as Promise<T>;
const join = (p_name: string) => anon<string>('quiz_join', { p_code: code, p_name, p_avatar: '🦊' });
const me = (p_token: string) => anon<PlayerState>('quiz_me', { p_token });
const state = () => host<HostState>('quiz_host', { p_quiz: quiz });
const answer = (p_token: string, p_question: string, p_vals: unknown[], p_final = true) =>
  anon<boolean>('quiz_answer', { p_token, p_question, p_vals: JSON.stringify(p_vals), p_final });
const open = async (q: string) => {
  await host('quiz_show', { p_quiz: quiz, p_question: q });
  await host('quiz_start', { p_quiz: quiz, p_question: q, p_seconds: 30 });
};
/** Сдвинуть закрытие вопроса на столько секунд назад */
const closedAgo = (q: string, s: number) =>
  db.query(`update quiz_rounds set closes_at = now() - make_interval(secs => $2) where question_id = $1`, [q, s]);

beforeEach(async () => {
  db = await createDb();
  await db.query('insert into auth.users values ($1)', [STRANGER]);
  quiz = await host('quiz_create', { p_title: 'Проба', p_content: JSON.stringify(content) });
  code = (await state()).code;
}, 30_000);

it('схему можно запустить повторно, данные останутся', async () => {
  await db.exec(schemaSql());
  expect((await state()).title).toBe('Проба');
});

describe('доступ', () => {
  it('таблицы и функции ведущего закрыты для участников', async () => {
    for (const role of ['anon', 'authenticated']) {
      await db.exec(`set role ${role}`);
      for (const table of ['quizzes', 'quiz_rounds', 'quiz_players', 'quiz_answers'])
        await expect(db.query(`select * from ${table}`)).rejects.toThrow(/permission denied/);
      await db.exec('reset role');
    }
    await expect(anon('quiz_host', { p_quiz: quiz })).rejects.toThrow(/permission denied/);
    await expect(anon('quiz_find_question', { p_content: '{}', p_question: 'q1' })).rejects.toThrow(/permission denied/);
  });
  it('чужой ведущий не видит и не меняет квиз', async () => {
    expect(await rpc(db, 'quiz_list', {}, STRANGER)).toEqual([]);
    const player = { p_player: STRANGER }, question = { p_question: 'q1' };
    for (const [fn, args] of Object.entries({
      quiz_host: {}, quiz_delete: {}, quiz_reset: {}, quiz_show: question, quiz_close: question,
      quiz_start: { ...question, p_seconds: 30 }, quiz_extend: { ...question, p_seconds: 30 },
      quiz_rule: { ...question, p_field: 0, p_key: 'а', p_verdict: true }, quiz_set_rating: { p_rating: '[]' },
      quiz_kick: player, quiz_allow_rejoin: player,
    })) await expect(rpc(db, fn, { p_quiz: quiz, ...args }, STRANGER), fn).rejects.toThrow(/Квиз не найден/);
  });
  it('участник никогда не получает правильный ответ, а варианты — только после старта', async () => {
    const t = await join('Аня');
    for (const q of ['q1', 'q2', 'q3']) {
      await host('quiz_show', { p_quiz: quiz, p_question: q });
      expect((await me(t)).question).not.toHaveProperty('options');
      await host('quiz_start', { p_quiz: quiz, p_question: q, p_seconds: 30 });
      const seen = JSON.stringify(await me(t));
      for (const secret of ['СЕКРЕТ', 'correct', 'accept', 'pairs', 'prompt']) expect(seen).not.toContain(secret);
    }
    expect((await me(t)).question).toMatchObject({ left: ['А', 'Б'], right: ['1', '2'], number: 3, blockCount: 3 });
  });
});

describe('вход', () => {
  it('не пускает под занятым именем, пока ведущий не разрешит, и сохраняет ответы', async () => {
    const old = await join('Алёна');
    await open('q1');
    await answer(old, 'q1', [1]);
    await expect(join(' алена ')).rejects.toThrow(/уже занято/);
    await host('quiz_allow_rejoin', { p_quiz: quiz, p_player: (await state()).players[0].id });
    const fresh = await join('Алена');
    expect(await me(old)).toBeNull();
    expect((await me(fresh)).vals).toEqual([1]);
    await expect(join('Алена')).rejects.toThrow(/уже занято/);
  });
  it('объясняет неверную ссылку и пустое имя', async () => {
    await expect(anon('quiz_join', { p_code: 'нет', p_name: 'Аня', p_avatar: '🦊' })).rejects.toThrow(/Квиз не найден/);
    await expect(join('  ')).rejects.toThrow(/Напиши своё имя/);
  });
});

describe('ответы и таймер', () => {
  it('не принимает ответ до старта', async () => {
    const t = await join('Аня');
    await host('quiz_show', { p_quiz: quiz, p_question: 'q1' });
    expect(await answer(t, 'q1', [1])).toBe(false);
  });
  it('сохраняет черновик, а отправленный ответ не меняет', async () => {
    const t = await join('Аня');
    await open('q2');
    expect(await answer(t, 'q2', ['пер'], false)).toBe(true);
    expect(await answer(t, 'q2', ['первый'], true)).toBe(true);
    expect(await answer(t, 'q2', ['второй'], true)).toBe(false);
    expect((await state()).answers).toMatchObject([{ vals: ['первый'], final: true }]);
  });
  it('даёт 3 секунды запаса после закрытия и не больше', async () => {
    const t = await join('Аня');
    await open('q1');
    await closedAgo('q1', 1);
    expect(await answer(t, 'q1', [0], false)).toBe(true);
    await closedAgo('q1', 5);
    expect(await answer(t, 'q1', [1], false)).toBe(false);
  });
  it('отправка без изменений не ухудшает время ответа', async () => {
    const t = await join('Аня');
    await open('q1');
    await answer(t, 'q1', [1], false);
    const before = (await state()).answers[0].at;
    await new Promise((r) => setTimeout(r, 20));
    await answer(t, 'q1', [1], true);
    expect((await state()).answers[0]).toMatchObject({ at: before, final: true });
  });
  it('старт не сбрасывает таймер, «+15» открывает приём снова, «закрыть» закрывает', async () => {
    const t = await join('Аня');
    await open('q1');
    const closes = (await state()).rounds.q1.closesAt;
    await host('quiz_start', { p_quiz: quiz, p_question: 'q1', p_seconds: 300 });
    expect((await state()).rounds.q1.closesAt).toBe(closes);
    await closedAgo('q1', 10);
    await host('quiz_extend', { p_quiz: quiz, p_question: 'q1', p_seconds: 15 });
    expect(await answer(t, 'q1', [1])).toBe(true);
    await host('quiz_close', { p_quiz: quiz, p_question: 'q1' });
    const s = await state();
    expect(Date.parse(s.rounds.q1.closesAt)).toBeLessThanOrEqual(Date.parse(s.now));
  });
  it('следующий вопрос закрывает предыдущий и прячет рейтинг', async () => {
    const t = await join('Аня');
    await open('q1');
    await host('quiz_set_rating', { p_quiz: quiz, p_rating: '[]' });
    expect((await me(t)).rating).toEqual([]);
    await host('quiz_show', { p_quiz: quiz, p_question: 'q2' });
    const s = await state();
    expect(Date.parse(s.rounds.q1.closesAt)).toBeLessThanOrEqual(Date.parse(s.now));
    expect((await me(t)).rating).toBeNull();
  });
});

it('решения по ответам добавляются и отменяются по одному', async () => {
  const rule = (p_key: string, p_verdict: boolean | null) =>
    host('quiz_rule', { p_quiz: quiz, p_question: 'q2', p_field: 0, p_key, p_verdict });
  await rule('раз', true);
  await rule('два', false);
  expect((await state()).rulings).toEqual({ 'q2#0': { раз: true, два: false } });
  await rule('раз', null);
  expect((await state()).rulings).toEqual({ 'q2#0': { два: false } });
});

it('сброс убирает участников и ответы, но не вопросы', async () => {
  const t = await join('Аня');
  await open('q1');
  await answer(t, 'q1', [1]);
  await host('quiz_reset', { p_quiz: quiz });
  expect(await state()).toMatchObject({ players: [], answers: [], rounds: {}, current: null, content });
  expect(await me(t)).toBeNull();
});
