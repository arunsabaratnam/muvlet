import { encryptedStorage, type Cipher, type FileStore, type KeyStore } from './session-storage';

/** A reversible stand-in for AES, and in-memory keys and files. */
function setup() {
  const files = new Map<string, string>();
  let key: string | null = null;
  let keysMade = 0;
  const cipher: Cipher = {
    async newKey() {
      keysMade++;
      return `key-${keysMade}`;
    },
    async encrypt(plain, keyHex) {
      return `sealed:${Buffer.from(JSON.stringify([plain, keyHex])).toString('base64')}`;
    },
    async decrypt(sealed, keyHex) {
      if (!sealed.startsWith('sealed:')) throw new Error('not ours');
      const [plain, sealedWith] = JSON.parse(Buffer.from(sealed.slice(7), 'base64').toString());
      if (sealedWith !== keyHex) throw new Error('wrong key');
      return plain;
    },
  };
  const keys: KeyStore = {
    get: async () => key,
    set: async (value) => {
      key = value;
    },
  };
  const fileStore: FileStore = {
    read: async (name) => files.get(name) ?? null,
    write: async (name, text) => {
      files.set(name, text);
    },
    remove: async (name) => {
      files.delete(name);
    },
  };
  return {
    storage: encryptedStorage({ cipher, keys, files: fileStore }),
    files,
    keysMade: () => keysMade,
    loseKey: () => {
      key = null;
    },
  };
}

const SESSION = '{"access_token":"abc.def.ghi","refresh_token":"r1"}';

test('stores only ciphertext', async () => {
  const { storage, files } = setup();
  await storage.setItem('sb-x-auth-token', SESSION);
  const onDisk = files.get('sb-x-auth-token')!;
  expect(onDisk).toBeDefined();
  expect(onDisk).not.toContain('abc.def.ghi');
  expect(onDisk).not.toContain('r1');
});

test('reads back what it stored', async () => {
  const { storage } = setup();
  await storage.setItem('sb-x-auth-token', SESSION);
  expect(await storage.getItem('sb-x-auth-token')).toBe(SESSION);
});

test('makes the key once and reuses it', async () => {
  const { storage, keysMade } = setup();
  await Promise.all([storage.setItem('a', '1'), storage.setItem('b', '2')]);
  await storage.setItem('a', '3');
  expect(keysMade()).toBe(1);
  expect(await storage.getItem('b')).toBe('2');
});

test('a file it cannot decrypt reads as signed out and is removed', async () => {
  const { storage, files } = setup();
  await storage.setItem('sb-x-auth-token', SESSION);
  files.set('sb-x-auth-token', 'garbage');
  expect(await storage.getItem('sb-x-auth-token')).toBeNull();
  expect(files.has('sb-x-auth-token')).toBe(false);
});

test('a restored backup without the key reads as signed out', async () => {
  // A device backup carries the file to a new phone, but the key never leaves the old one.
  const { storage, files, loseKey } = setup();
  await storage.setItem('sb-x-auth-token', SESSION);
  loseKey();
  expect(await storage.getItem('sb-x-auth-token')).toBeNull();
  expect(files.has('sb-x-auth-token')).toBe(false);
});

test('nothing stored reads as nothing', async () => {
  const { storage } = setup();
  expect(await storage.getItem('sb-x-auth-token')).toBeNull();
});

test('removeItem deletes the file', async () => {
  const { storage, files } = setup();
  await storage.setItem('sb-x-auth-token', SESSION);
  await storage.removeItem('sb-x-auth-token');
  expect(files.has('sb-x-auth-token')).toBe(false);
});
