import type { QuizContent, RatingRow, RatingSnapshot, Round } from './types';

/** Что увидят участники: строки рейтинга, сыгранные блоки и отметка «квиз завершён» */
export function buildSnapshot(content: QuizContent, rounds: Record<string, Round>, rows: RatingRow[], final: boolean): RatingSnapshot {
  const blocks = content.blocks
    .map((b, index) => ({ index, title: b.title, played: b.questions.some((q) => rounds[q.id]) }))
    .filter((b) => b.played)
    .map(({ index, title }) => ({ index, title }));
  return { blocks, rows, final };
}

/** Сохранённый рейтинг. Самые первые версии хранили просто массив строк */
export function readSnapshot(raw: unknown): RatingSnapshot | null {
  if (!raw) return null;
  if (Array.isArray(raw)) return { blocks: [], rows: raw as RatingRow[], final: false };
  const s = raw as Partial<RatingSnapshot>;
  return { blocks: s.blocks ?? [], rows: s.rows ?? [], final: !!s.final };
}

/** Чтобы понять, отстаёт ли показанный рейтинг от текущих баллов */
export const snapshotSignature = (s: RatingSnapshot) =>
  [s.blocks.map((b) => b.index).join(), ...s.rows.map((r) => `${r.playerId}:${r.name}:${r.avatar}:${r.byBlock.join('/')}`)].join('|');

export interface RankedRow extends RatingRow {
  /** Баллы во вкладке: всего или за один блок */
  score: number;
}

/** Места по сумме (block = null) или по одному блоку. Одинаковые баллы — одно место: 1, 1, 3 */
export function rankBy(rows: RatingRow[], block: number | null): RankedRow[] {
  const ranked = rows.map((r) => ({ ...r, score: block === null ? r.total : (r.byBlock[block] ?? 0) }));
  ranked.sort((a, b) => b.score - a.score || a.name.localeCompare(b.name, 'ru'));
  ranked.forEach((r, i) => { r.place = i > 0 && ranked[i - 1].score === r.score ? ranked[i - 1].place : i + 1; });
  return ranked;
}
