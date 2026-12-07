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
