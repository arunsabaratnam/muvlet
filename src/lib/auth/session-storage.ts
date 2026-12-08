/**
 * Where supabase-js keeps the sign-in session: encrypted, with a key that never leaves this phone
 * (spec D7). A device backup carries only ciphertext, which is useless without the key, so a
 * restored backup can't sign anyone in on another phone.
 *
 * The parts are passed in, so the rules here are tested with stand-ins; device-storage.ts wires
 * the real ones (expo-crypto, expo-secure-store, expo-file-system).
 */

export type Cipher = {
  newKey(): Promise<string>;
  encrypt(plain: string, keyHex: string): Promise<string>;
  decrypt(sealed: string, keyHex: string): Promise<string>;
};
export type KeyStore = { get(): Promise<string | null>; set(keyHex: string): Promise<void> };
export type FileStore = {
  read(name: string): Promise<string | null>;
  write(name: string, text: string): Promise<void>;
  remove(name: string): Promise<void>;
};

/** The storage interface supabase-js asks for. */
export type SessionStorage = {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
};

export function encryptedStorage({ cipher, keys, files }: { cipher: Cipher; keys: KeyStore; files: FileStore }): SessionStorage {
  // One key for this phone, made the first time something is stored, even if two writes race.
  let making: Promise<string> | null = null;
  function keyForWriting() {
    making ??= (async () => {
      const existing = await keys.get();
      if (existing) return existing;
      const made = await cipher.newKey();
      await keys.set(made);
      return made;
    })().catch((error) => {
      making = null;
      throw error;
    });
    return making;
  }

  return {
    async getItem(name) {
      const sealed = await files.read(name);
      if (sealed === null) return null;
      // A keychain that can't be read right now throws, and that's passed on rather than read as
      // "signed out". Only a missing key or a file that won't decrypt means there's no session.
      const key = await keys.get();
      if (key) {
        try {
          return await cipher.decrypt(sealed, key);
        } catch {
          // Not ours, damaged, or from another key: there's no session to recover.
        }
      }
      await files.remove(name);
      return null;
    },
    async setItem(name, value) {
      const key = await keyForWriting();
      await files.write(name, await cipher.encrypt(value, key));
    },
    async removeItem(name) {
      await files.remove(name);
    },
  };
}
