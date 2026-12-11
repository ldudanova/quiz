import { describe, expect, it } from 'vitest';
import { buildSnapshot, rankBy, readSnapshot, snapshotSignature } from './rating';
import type { QuizContent, RatingRow } from './types';

const row = (playerId: string, name: string, byBlock: number[]): RatingRow =>
  ({ playerId, name, avatar: '🦉', place: 0, total: byBlock.reduce((a, b) => a + b, 0), byBlock });
const rows = [row('a', 'Аня', [1, 5, 0]), row('b', 'Боря', [4, 1, 0]), row('c', 'Вика', [4, 2, 0])];

describe('rankBy', () => {
  it('по сумме: одинаковые баллы делят место, следующее пропускается', () => {
    expect(rankBy(rows, null).map((r) => [r.name, r.place, r.score])).toEqual([['Аня', 1, 6], ['Вика', 1, 6], ['Боря', 3, 5]]);
  });
  it('по одному блоку', () => {
    expect(rankBy(rows, 0).map((r) => [r.name, r.place, r.score])).toEqual([['Боря', 1, 4], ['Вика', 1, 4], ['Аня', 3, 1]]);
    expect(rankBy(rows, 1).map((r) => r.name)).toEqual(['Аня', 'Вика', 'Боря']);
  });
  it('не меняет исходные строки', () => {
    rankBy(rows, 0);
    expect(rows[0].place).toBe(0);
  });
});

describe('снимок рейтинга', () => {
  const content: QuizContent = {
    blocks: ['Один', 'Два', 'Три'].map((title, b) => ({
      title, points: 1, speedBonus: 0, questions: [{ id: `q${b}`, kind: 'choice', prompt: '', options: ['а', 'б'], correct: 0 }],
    })),
  };
  it('берёт только сыгранные блоки', () => {
    const at = { opensAt: '', closesAt: '' };
    const s = buildSnapshot(content, { q0: at, q2: at }, rows, true);
    expect(s.blocks).toEqual([{ index: 0, title: 'Один' }, { index: 2, title: 'Три' }]);
    expect(s.final).toBe(true);
  });
  it('читает старый формат — просто массив строк', () => {
    expect(readSnapshot(rows)).toEqual({ blocks: [], rows, final: false });
    expect(readSnapshot(null)).toBeNull();
  });
  it('подпись меняется, когда меняются баллы в блоке', () => {
    const s = buildSnapshot(content, {}, rows, false);
    const changed = buildSnapshot(content, {}, [row('a', 'Аня', [2, 4, 0]), rows[1], rows[2]], false);
    expect(snapshotSignature(s)).not.toBe(snapshotSignature(changed));
  });
});
