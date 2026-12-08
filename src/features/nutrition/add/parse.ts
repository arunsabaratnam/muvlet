/**
 * A typed amount as a number; null when it isn't one. "1,5" is one and a half, but "1,200" is
 * twelve hundred: a comma before groups of three digits separates thousands.
 */
export function parseNumber(text: string): number | null {
  const trimmed = text.trim();
  const normalized = /^\d{1,3}(,\d{3})+$/.test(trimmed)
    ? trimmed.replace(/,/g, '')
    : trimmed.replace(',', '.');
  return /^(\d+(\.\d*)?|\.\d+)$/.test(normalized) ? Number(normalized) : null;
}

/** Above these, a typed number is a slip of the thumb, not a meal. */
export const MAX_KCAL = 10000;
export const MAX_GRAMS = 1000;

/** The number when it's at most `max`, otherwise null. */
export const within = (value: number | null, max: number) => (value !== null && value <= max ? value : null);
