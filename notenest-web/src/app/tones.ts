/** Gives every note (or tag) a stable pastel colour, 0-5, from its id. */
export function toneOf(key: string): number {
  let h = 5381;
  for (let i = 0; i < key.length; i++) h = (h * 33 + key.charCodeAt(i)) >>> 0;
  return (h ^ (h >>> 11)) % 6;
}
export const toneClass = (key: string) => `tone-${toneOf(key)}`;
