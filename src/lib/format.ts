/** plural(2, 'балл', 'балла', 'баллов') → «2 балла» */
export function plural(n: number, one: string, few: string, many: string): string {
  const d = Math.abs(n) % 10, h = Math.abs(n) % 100;
  const word = h > 10 && h < 20 ? many : d === 1 ? one : d >= 2 && d <= 4 ? few : many;
  return `${n} ${word}`;
}
export const points = (n: number) => plural(n, 'балл', 'балла', 'баллов');
export const joinUrl = (code: string) => `${window.location.origin}${window.location.pathname}#/${code}`;
export const AVATARS = ['🦉', '🐈‍⬛', '🐸', '🐉', '🦄', '🦊', '🐺', '🦁', '🐍', '🦅', '🦡', '🐭', '🕷️', '🦇', '🧙', '🧚', '🧛', '👻', '🎃', '🍄', '🔮', '🌙', '⚡', '🔥'];
