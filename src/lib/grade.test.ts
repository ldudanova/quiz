import { describe, expect, it } from 'vitest';
import { answerKey, computeRating, editDistance, gradeAnswer, groupAnswers, pendingGroups } from './grade';
import type { Answer, Block, HostPlayer, MatchQuestion, TextQuestion } from './types';
import { parseQuizFile } from './validate';

const text = (accept: string[], extra: Partial<TextQuestion> = {}): TextQuestion =>
  ({ id: 't', kind: 'text', prompt: '?', fields: [{ accept }], ...extra });
const grade = (q: TextQuestion, value: string, rulings = {}) => gradeAnswer(q, [value], rulings)[0];

describe('сравнение текстов', () => {
  it('не замечает регистр, ё, дефисы, кавычки, пробелы и ударения', () => {
    expect(answerKey(' «Ростов-на-Дону»! ')).toBe(answerKey('ростов на дону'));
    expect(answerKey('Ёлка')).toBe(answerKey('елка'));
    expect(answerKey('Моско́вский')).toBe('московский');
  });
  it('считает расстояние между словами', () => {
    expect(editDistance('кот', 'кит')).toBe(1);
    expect(editDistance('', 'кит')).toBe(3);
  });
});

describe('проверка текста', () => {
  it('принимает любой из верных вариантов', () => {
    expect(grade(text(['Санкт-Петербург', 'Питер']), 'питер')).toEqual({ verdict: 'yes' });
  });
  it('прощает опечатку в длинном слове и говорит об этом', () => {
    expect(grade(text(['Барселона']), 'борселона')).toEqual({ verdict: 'yes', reason: 'typo' });
  });
  it('не прощает опечатку в коротком слове, числе и строгом вопросе', () => {
    expect(grade(text(['карта']), 'парта').verdict).toBe('check');
    expect(grade(text(['1234567']), '1234568').verdict).toBe('check');
    expect(grade(text(['Барселона'], { strict: true }), 'Борселона').verdict).toBe('check');
  });
  it('не принимает за опечатку другое короткое слово во фразе и потерянное «не»', () => {
    expect(grade(text(['в большую карту']), 'в большую парту').verdict).toBe('check');
    expect(grade(text(['Невозможность полёта']), 'возможность полёта').verdict).toBe('check');
    expect(grade(text(['не любит зиму']), 'любит зиму').verdict).toBe('check');
    expect(grade(text(['Невозможность полёта']), 'невозможнасть полета').reason).toBe('typo');
  });
  it('отдаёт ведущему непохожий ответ, а пустой считает неверным', () => {
    expect(grade(text(['Париж']), 'столица Франции').verdict).toBe('check');
    expect(grade(text(['Париж']), ' … ').verdict).toBe('no');
    expect(gradeAnswer(text(['Париж']), undefined, {})[0].verdict).toBe('no');
  });
  it('решение ведущего важнее автопроверки', () => {
    const q = text(['Барселона']);
    expect(grade(q, 'Столица Каталонии', { 't#0': { столицакаталонии: true } }).verdict).toBe('yes');
    expect(grade(q, 'Борселона', { 't#0': { борселона: false } }).verdict).toBe('no');
  });
  it('ответ «constructor» не ломает поиск решений', () => {
    expect(grade(text(['Париж']), 'constructor', { 't#0': {} }).verdict).toBe('check');
  });
});

it('сопоставление верно, только если верны все пары', () => {
  const q: MatchQuestion = { id: 'm', kind: 'match', prompt: '?', left: ['А', 'Б'], right: ['1', '2'], pairs: [1, 0] };
  expect(gradeAnswer(q, [1, 0], {})[0].verdict).toBe('yes');
  expect(gradeAnswer(q, [1, null], {})[0].verdict).toBe('no');
});

describe('рейтинг', () => {
  const players: HostPlayer[] = ['Аня', 'Боря', 'Вера'].map((name) => ({ id: name, name, avatar: '🦊', online: true, canRejoin: false }));
  const answer = (questionId: string, playerId: string, vals: Answer['vals'], s = 0): Answer =>
    ({ questionId, playerId, vals, final: true, at: new Date(Date.UTC(2026, 0, 1, 0, 0, s)).toISOString() });
  const fast: Block = {
    title: 'Быстрый', points: 1, speedBonus: 1,
    questions: [{ id: 'c', kind: 'choice', prompt: '?', options: ['x', 'y'], correct: 1 }],
  };
  const gaps: Block = {
    title: 'Пропуски', points: 1, speedBonus: 0,
    questions: [{ id: 'g', kind: 'text', prompt: '?', fields: [{ accept: ['небо'] }, { accept: ['море'] }] }],
  };
  const content = { blocks: [fast, gaps] };

  it('даёт бонус первому верному, даже если кто-то быстрее ошибся', () => {
    const rows = computeRating({ content, players, rulings: {}, answers: [
      answer('c', 'Аня', [0], 1), answer('c', 'Боря', [1], 5), answer('c', 'Вера', [1], 3)] });
    expect(rows.map((r) => [r.name, r.total])).toEqual([['Вера', 2], ['Боря', 1], ['Аня', 0]]);
  });
  it('даёт балл за каждое верное поле и делит места при равенстве', () => {
    const rows = computeRating({ content, players, rulings: {}, answers: [
      answer('g', 'Аня', ['небо', 'море']), answer('g', 'Боря', ['Небо', 'Море']), answer('g', 'Вера', ['небо', 'лес'])] });
    expect(rows.map((r) => [r.name, r.place, r.byBlock])).toEqual([['Аня', 1, [0, 2]], ['Боря', 1, [0, 2]], ['Вера', 3, [0, 1]]]);
  });
  it('объединяет одинаковые спорные ответы и не торопит с открытым вопросом', () => {
    const answers = [answer('g', 'Аня', ['Тучи', '']), answer('g', 'Боря', ['тучи!', 'море'])];
    const groups = groupAnswers(gaps.questions[0] as TextQuestion, answers, {});
    expect(groups[0]).toMatchObject({ text: 'Тучи', playerIds: ['Аня', 'Боря'], grade: { verdict: 'check' } });
    const data = { content, players, answers, rulings: {} };
    expect(pendingGroups(data, () => false)).toHaveLength(1);
    expect(pendingGroups(data, () => true)).toHaveLength(0);
  });
});

describe('файл с квизом', () => {
  const file = (questions: unknown[]) => JSON.stringify({ title: 'Т', blocks: [{ title: 'Б', points: 1, speedBonus: 0, questions }] });
  const ok = { id: '1', kind: 'choice', prompt: '?', options: ['x', 'y'], correct: 0 };
  it('принимает правильный файл', () => {
    expect(parseQuizFile(file([ok])).content.blocks[0].questions).toHaveLength(1);
  });
  it('объясняет, где ошибка', () => {
    expect(() => parseQuizFile('{')).toThrow(/Это не файл квиза/);
    expect(() => parseQuizFile(file([ok, { ...ok, id: '2', correct: 2 }]))).toThrow('«Б», вопрос 2: не указан верный вариант');
    expect(() => parseQuizFile(file([ok, ok]))).toThrow(/уже занят/);
  });
});
