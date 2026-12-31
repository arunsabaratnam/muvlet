/** A new record id: time-ordered, with a random tail so two made in one millisecond differ. */
export function newId() {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}
