import {
  AESEncryptionKey,
  AESKeySize,
  AESSealedData,
  aesDecryptAsync,
  aesEncryptAsync,
} from 'expo-crypto';
import { Directory, File, Paths } from 'expo-file-system';
import * as SecureStore from 'expo-secure-store';

import { encryptedStorage, type Cipher, type FileStore, type KeyStore, type SessionStorage } from './session-storage';

/*
 * The real parts behind encryptedStorage (spec D7, checked on the simulator in the spike, §19):
 * AES-256-GCM from expo-crypto, a key in the Keychain/Keystore that never leaves this phone, and
 * ciphertext in the app's documents folder (never the synced kv table).
 */

const KEY_NAME = 'muvlet.session-key';
// Readable after the phone's first unlock since it started, so background refreshes work, and
// never copied into a backup or to another device.
const KEY_OPTIONS = { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY };

const cipher: Cipher = {
  async newKey() {
    const key = await AESEncryptionKey.generate(AESKeySize.AES256);
    return key.encoded('hex');
  },
  async encrypt(plain, keyHex) {
    const key = await AESEncryptionKey.import(keyHex, 'hex');
    const sealed = await aesEncryptAsync(new TextEncoder().encode(plain), key);
    return sealed.combined('base64');
  },
  async decrypt(sealed, keyHex) {
    const key = await AESEncryptionKey.import(keyHex, 'hex');
    const bytes = await aesDecryptAsync(AESSealedData.fromCombined(sealed), key);
    return new TextDecoder().decode(bytes);
  },
};

const keys: KeyStore = {
  get: () => SecureStore.getItemAsync(KEY_NAME, KEY_OPTIONS),
  set: (keyHex) => SecureStore.setItemAsync(KEY_NAME, keyHex, KEY_OPTIONS),
};

const folder = () => new Directory(Paths.document, 'auth');
/** A storage key as a safe file name ("sb-abc-auth-token" → "sb-abc-auth-token.enc"). */
const fileFor = (name: string) => new File(folder(), `${name.replace(/[^A-Za-z0-9._-]/g, '_')}.enc`);

const files: FileStore = {
  async read(name) {
    const file = fileFor(name);
    return file.exists ? file.text() : null;
  },
  async write(name, text) {
    folder().create({ intermediates: true, idempotent: true });
    fileFor(name).write(text);
  },
  async remove(name) {
    const file = fileFor(name);
    if (file.exists) file.delete();
  },
};

let storage: SessionStorage | null = null;

/** The app's session storage: one per app, so its key is made only once. */
export function deviceStorage(): SessionStorage {
  return (storage ??= encryptedStorage({ cipher, keys, files }));
}
