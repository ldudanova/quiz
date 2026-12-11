// Содержимое квиза (колонка quizzes.content и файл для загрузки)

interface QuestionBase {
  id: string;
  /** Текст вопроса: видит только ведущий, участники видят его на общем экране */
  prompt: string;
  /** Подсказка для ведущего, например «ответ на слайде 12» */
  note?: string;
  /** Время на ответ; если не задано — из блока, затем по типу вопроса */
  seconds?: number;
}
export interface ChoiceQuestion extends QuestionBase {
  kind: 'choice';
  options: string[];
  /** Номер верного варианта, с 0 */
  correct: number;
}
export interface TextField {
  label?: string;
  /** Верные ответы; первый показывается ведущему */
  accept: string[];
}
export interface TextQuestion extends QuestionBase {
  kind: 'text';
  /** Каждое поле оценивается отдельно: балл за каждое верное */
  fields: TextField[];
  /** Не прощать опечатки: для вопросов, где одна буква меняет смысл */
  strict?: boolean;
}
export interface MatchQuestion extends QuestionBase {
  kind: 'match';
  left: string[];
  right: string[];
  /** pairs[i] — номер правильного элемента right для left[i], с 0 */
  pairs: number[];
}
export type Question = ChoiceQuestion | TextQuestion | MatchQuestion;

export interface Block {
  title: string;
  /** Баллы за верный ответ (в вопросах с несколькими полями — за каждое) */
  points: number;
  /** Добавка первому, кто ответил верно; 0 — выключена */
  speedBonus: number;
  seconds?: number;
  questions: Question[];
}
export interface QuizContent {
  blocks: Block[];
}

/** Ответ: номер варианта, номера пар или тексты по полям. null — не выбрано */
export type Vals = (string | number | null)[];

export interface RatingRow {
  playerId: string;
  name: string;
  avatar: string;
  place: number;
  total: number;
  /** Баллы по блокам, в порядке блоков */
  byBlock: number[];
}

/** Рейтинг, который ведущий открыл участникам */
export interface RatingSnapshot {
  /** Сыгранные блоки: index — номер в content.blocks и в RatingRow.byBlock */
  blocks: { index: number; title: string }[];
  rows: RatingRow[];
  /** Квиз завершён: участники видят итоги и конфетти */
  final: boolean;
}

export interface Round {
  opensAt: string;
  closesAt: string;
}

// Ответ quiz_me
export interface PlayerState {
  now: string;
  title: string;
  me: { id: string; name: string; avatar: string };
  question: PublicQuestion | null;
  opensAt: string | null;
  closesAt: string | null;
  vals: Vals | null;
  final: boolean;
  rating: RatingSnapshot | null;
}
export interface PublicQuestion {
  id: string;
  kind: Question['kind'];
  number: number;
  blockTitle: string;
  blockCount: number;
  options?: string[] | null;
  left?: string[] | null;
  right?: string[] | null;
  fieldLabels?: string[] | null;
}

// Ответ quiz_lobby
export interface LobbyState {
  title: string;
  rating: RatingSnapshot | null;
  players: { name: string; avatar: string }[];
}

// Ответ quiz_host
export interface HostPlayer {
  id: string;
  name: string;
  avatar: string;
  online: boolean;
  canRejoin: boolean;
}
export interface Answer {
  questionId: string;
  playerId: string;
  vals: Vals;
  final: boolean;
  at: string;
}
/** Ключ — «id вопроса#номер поля», внутри — ответ в сравнимом виде → засчитан или нет */
export type Rulings = Record<string, Record<string, boolean>>;
export interface HostState {
  now: string;
  id: string;
  title: string;
  code: string;
  content: QuizContent;
  rulings: Rulings;
  current: string | null;
  rating: RatingSnapshot | null;
  rounds: Record<string, Round>;
  players: HostPlayer[];
  answers: Answer[];
}
export interface QuizListItem {
  id: string;
  title: string;
  code: string;
  blocks: number;
  questions: number;
  players: number;
}
