import type { QuizContent } from './types';

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const isText = (v: unknown): v is string => typeof v === 'string' && v.trim() !== '';
const isTexts = (v: unknown, min: number): v is string[] => Array.isArray(v) && v.length >= min && v.every(isText);
const isIndex = (v: unknown, length: number) => Number.isInteger(v) && (v as number) >= 0 && (v as number) < length;
const isPoints = (v: unknown) => typeof v === 'number' && v >= 0 && v <= 100;
const isSeconds = (v: unknown) => v === undefined || (Number.isInteger(v) && (v as number) >= 5 && (v as number) <= 3600);

/** Проверяет файл с квизом. Бросает ошибку, в которой сказано, какой вопрос исправить */
export function parseQuizFile(json: string): { title: string; content: QuizContent } {
  let data: unknown;
  try {
    data = JSON.parse(json);
  } catch {
    throw new Error('Это не файл квиза: не получилось прочитать JSON');
  }
  if (!isObj(data) || !isText(data.title)) throw new Error('В файле нет названия квиза (title)');
  if (!Array.isArray(data.blocks) || data.blocks.length === 0) throw new Error('В файле нет блоков (blocks)');

  const ids = new Set<string>();
  data.blocks.forEach((b: unknown, bi) => {
    if (!isObj(b) || !isText(b.title)) throw new Error(`Блок ${bi + 1}: нет названия`);
    if (!isPoints(b.points) || !isPoints(b.speedBonus)) throw new Error(`«${b.title}»: неверно заданы баллы`);
    if (!isSeconds(b.seconds)) throw new Error(`«${b.title}»: неверно задано время`);
    if (!Array.isArray(b.questions) || b.questions.length === 0) throw new Error(`«${b.title}»: нет вопросов`);
    b.questions.forEach((q: unknown, qi) => {
      const fail = (why: string) => new Error(`«${b.title}», вопрос ${qi + 1}: ${why}`);
      if (!isObj(q) || !isText(q.id) || !isText(q.prompt)) throw fail('нет id или текста вопроса');
      if (ids.has(q.id)) throw fail(`id «${q.id}» уже занят другим вопросом`);
      ids.add(q.id);
      if (!isSeconds(q.seconds)) throw fail('неверно задано время');
      if (q.kind === 'choice') {
        if (!isTexts(q.options, 2)) throw fail('нужно минимум 2 варианта');
        if (!isIndex(q.correct, q.options.length)) throw fail('не указан верный вариант');
      } else if (q.kind === 'match') {
        const { left, right, pairs } = q;
        if (!isTexts(left, 2) || !isTexts(right, 2)) throw fail('нужно минимум 2 пары');
        if (!Array.isArray(pairs) || pairs.length !== left.length || !pairs.every((p) => isIndex(p, right.length)))
          throw fail('неверно заданы пары');
      } else if (q.kind === 'text') {
        if (!Array.isArray(q.fields) || q.fields.length === 0 || !q.fields.every((f) => isObj(f) && isTexts(f.accept, 1)))
          throw fail('не указан верный ответ');
      } else throw fail('неизвестный тип вопроса');
    });
  });
  return { title: data.title.trim(), content: { blocks: data.blocks as QuizContent['blocks'] } };
}
