/** An in-memory stand-in for expo-secure-store, used by every Jest test. */
const items = new Map<string, string>();

export const AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY = 'AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY';
export const WHEN_UNLOCKED_THIS_DEVICE_ONLY = 'WHEN_UNLOCKED_THIS_DEVICE_ONLY';

export async function getItemAsync(key: string) {
  return items.get(key) ?? null;
}
export async function setItemAsync(key: string, value: string) {
  items.set(key, value);
}
export async function deleteItemAsync(key: string) {
  items.delete(key);
}
