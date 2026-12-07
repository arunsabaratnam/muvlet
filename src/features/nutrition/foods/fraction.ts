const FRACTIONS: [number, string][] = [
  [1 / 4, '¼'],
  [1 / 3, '⅓'],
  [1 / 2, '½'],
  [2 / 3, '⅔'],
  [3 / 4, '¾'],
];

/** An amount as people write it: 0.5 → "½", 1.5 → "1½", 2 → "2", 0.4 → "0.4". */
export function fraction(n: number): string {
  const whole = Math.floor(n + 0.005);
  const rest = n - whole;
  if (rest < 0.005) return String(whole);
  const match = FRACTIONS.find(([value]) => Math.abs(value - rest) < 0.01);
  if (match) return whole ? `${whole}${match[1]}` : match[1];
  return String(Math.round(n * 10) / 10);
}
