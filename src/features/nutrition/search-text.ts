/** Text as search compares it: lower case, with accents taken off ("Éclair" → "eclair"). */
export function fold(text: string) {
  return text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

/** True when `name` holds every word of `query`, whatever their accents and capitals. */
export function holdsWords(name: string, query: string) {
  const words = fold(query).split(/\s+/).filter(Boolean);
  const folded = fold(name);
  return words.every((word) => folded.includes(word));
}
