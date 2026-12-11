import type { Answer, Block, HostPlayer, Question, QuizContent, RatingRow, Rulings, TextQuestion, Vals } from './types';

/** yes — верно, no — неверно, check — решает ведущий */
export type Verdict = 'yes' | 'no' | 'check';

export interface FieldGrade {
  verdict: Verdict;
  /** Почему так: простили опечатку или решил ведущий */
  reason?: 'typo' | 'host';
}

/** Ответ в сравнимом виде: только буквы и цифры, без регистра, ё = е. «Ростов-на-Дону» = «ростов на дону» */
export function answerKey(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀́]/g, '') // ударения; у й и ё другие значки, они остаются
    .normalize('NFC')
    .replace(/ё/g, 'е')
    .replace(/[^\p{L}\p{N}]/gu, '');
}

export function editDistance(a: string, b: string): number {
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = row;
  }
  return prev[b.length];
}

/** Сколько опечаток простить в слове: в коротких одна буква меняет смысл («карта» — «парта») */
function allowedTypos(word: string): number {
  if (/\d/.test(word) || word.length < 6) return 0;
  return word.length < 10 ? 1 : 2;
}

/** Тот же ответ с опечатками? Сверяем по словам, чтобы длинная фраза не прикрыла ошибку в коротком слове */
function isTypo(expected: string, actual: string): boolean {
  const words = (text: string) => text.split(/[\s-]+/).map(answerKey).filter(Boolean);
  const a = words(expected), b = words(actual);
  return a.length === b.length && a.every((word, i) =>
    editDistance(word, b[i]) <= allowedTypos(word)
    // «невозможно» и «возможно» — не опечатка
    && word.startsWith('не') === b[i].startsWith('не'));
}

const rulingId = (questionId: string, field: number) => `${questionId}#${field}`;

function gradeField(q: TextQuestion, field: number, value: unknown, rulings: Rulings): FieldGrade {
  const text = typeof value === 'string' ? value : '';
  const key = answerKey(text);
  if (!key) return { verdict: 'no' };

  const decided = rulings[rulingId(q.id, field)];
  if (decided && Object.hasOwn(decided, key)) return { verdict: decided[key] ? 'yes' : 'no', reason: 'host' };

  const { accept } = q.fields[field];
  if (accept.some((a) => answerKey(a) === key)) return { verdict: 'yes' };
  if (!q.strict && accept.some((a) => isTypo(a, text))) return { verdict: 'yes', reason: 'typo' };
  return { verdict: 'check' };
}

/** Оценка ответа по полям. У вариантов и сопоставления поле одно */
export function gradeAnswer(q: Question, vals: Vals | undefined, rulings: Rulings): FieldGrade[] {
  switch (q.kind) {
    case 'choice':
      return [{ verdict: vals?.[0] === q.correct ? 'yes' : 'no' }];
    case 'match':
      return [{ verdict: vals && q.pairs.every((p, i) => vals[i] === p) ? 'yes' : 'no' }];
    case 'text':
      return q.fields.map((_, i) => gradeField(q, i, vals?.[i], rulings));
  }
}

export interface GameData {
  content: QuizContent;
  players: HostPlayer[];
  answers: Answer[];
  rulings: Rulings;
}

/** Баллы за один вопрос: id участника → баллы */
export function scoreQuestion(block: Block, q: Question, answers: Answer[], rulings: Rulings): Map<string, number> {
  const scores = new Map<string, number>();
  let first: Answer | undefined;
  for (const a of answers) {
    if (a.questionId !== q.id) continue;
    const grades = gradeAnswer(q, a.vals, rulings);
    const right = grades.filter((g) => g.verdict === 'yes').length;
    scores.set(a.playerId, right * block.points);
    if (right === grades.length && (!first || Date.parse(a.at) < Date.parse(first.at))) first = a;
  }
  if (first && block.speedBonus) scores.set(first.playerId, scores.get(first.playerId)! + block.speedBonus);
  return scores;
}

export function computeRating({ content, players, answers, rulings }: GameData): RatingRow[] {
  const rows: RatingRow[] = players.map((p) => ({
    playerId: p.id, name: p.name, avatar: p.avatar, place: 0, total: 0, byBlock: content.blocks.map(() => 0),
  }));
  const byId = new Map(rows.map((r) => [r.playerId, r]));
  content.blocks.forEach((block, b) => {
    for (const q of block.questions) {
      for (const [id, points] of scoreQuestion(block, q, answers, rulings)) {
        const row = byId.get(id);
        if (!row) continue;
        row.byBlock[b] += points;
        row.total += points;
      }
    }
  });
  rows.sort((a, b) => b.total - a.total || a.name.localeCompare(b.name, 'ru'));
  // Одинаковые баллы — одно место: 1, 1, 3
  rows.forEach((r, i) => { r.place = i > 0 && rows[i - 1].total === r.total ? rows[i - 1].place : i + 1; });
  return rows;
}

/** Одинаковые ответы, которые ведущий решает одним нажатием */
export interface AnswerGroup {
  question: TextQuestion;
  field: number;
  key: string;
  /** Как написал первый из участников */
  text: string;
  playerIds: string[];
  grade: FieldGrade;
}

export function groupAnswers(q: TextQuestion, answers: Answer[], rulings: Rulings): AnswerGroup[] {
  const groups = new Map<string, AnswerGroup>();
  for (const a of answers) {
    if (a.questionId !== q.id) continue;
    q.fields.forEach((_, field) => {
      const text = String(a.vals[field] ?? '').trim();
      const key = answerKey(text);
      if (!key) return;
      const id = `${field}#${key}`;
      const group = groups.get(id);
      if (group) group.playerIds.push(a.playerId);
      else groups.set(id, { question: q, field, key, text, playerIds: [a.playerId], grade: gradeField(q, field, text, rulings) });
    });
  }
  return [...groups.values()].sort((a, b) => a.field - b.field);
}

/** Всё, что ждёт решения ведущего (кроме вопроса, на который ещё отвечают) */
export function pendingGroups({ content, answers, rulings }: GameData, isOpen: (questionId: string) => boolean): AnswerGroup[] {
  return content.blocks
    .flatMap((b) => b.questions)
    .filter((q) => q.kind === 'text' && !isOpen(q.id))
    .flatMap((q) => groupAnswers(q as TextQuestion, answers, rulings))
    .filter((g) => g.grade.verdict === 'check');
}

export function secondsFor(block: Block, q: Question): number {
  return q.seconds ?? block.seconds ?? (q.kind === 'choice' ? 30 : 60);
}

export const letter = (i: number) => 'АБВГДЕЖЗ'[i] ?? String(i + 1);

export function correctAnswerText(q: Question): string {
  switch (q.kind) {
    case 'choice': return `${letter(q.correct)}. ${q.options[q.correct]}`;
    case 'match': return q.left.map((l, i) => `${l} — ${q.right[q.pairs[i]]}`).join(', ');
    case 'text': return q.fields.map((f) => f.accept[0]).join(' / ');
  }
}

export function answerText(q: Question, vals: Vals): string {
  switch (q.kind) {
    case 'choice': return typeof vals[0] === 'number' ? `${letter(vals[0])}. ${q.options[vals[0]]}` : '—';
    case 'match': return q.left.map((l, i) => `${l} — ${q.right[vals[i] as number] ?? '?'}`).join(', ');
    case 'text': return q.fields.map((_, i) => String(vals[i] ?? '').trim() || '—').join(' / ');
  }
}
