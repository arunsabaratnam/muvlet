/**
 * A stand-in for expo-crypto in Jest: real random bytes and SHA-256 from Node. AES is native-only,
 * so it throws here; tests that need a cipher pass their own.
 */
import { createHash, randomBytes, randomFillSync } from 'node:crypto';

export enum CryptoDigestAlgorithm {
  SHA256 = 'SHA-256',
}
export enum CryptoEncoding {
  HEX = 'hex',
  BASE64 = 'base64',
}
export function getRandomBytes(byteCount: number) {
  return new Uint8Array(randomBytes(byteCount));
}
export async function digestStringAsync(algorithm: CryptoDigestAlgorithm, data: string) {
  if (algorithm !== CryptoDigestAlgorithm.SHA256) throw new Error(`Unsupported in tests: ${algorithm}`);
  return createHash('sha256').update(data).digest('hex');
}
export function getRandomValues<T extends ArrayBufferView>(array: T): T {
  randomFillSync(new Uint8Array(array.buffer, array.byteOffset, array.byteLength));
  return array;
}
export async function digest(algorithm: CryptoDigestAlgorithm, data: ArrayBuffer | ArrayBufferView) {
  if (algorithm !== CryptoDigestAlgorithm.SHA256) throw new Error(`Unsupported in tests: ${algorithm}`);
  const bytes = ArrayBuffer.isView(data) ? Buffer.from(data.buffer, data.byteOffset, data.byteLength) : Buffer.from(data);
  return new Uint8Array(createHash('sha256').update(bytes).digest()).buffer;
}
export enum AESKeySize {
  AES256 = 256,
}
const nativeOnly = () => {
  throw new Error('AES is native-only; pass a test cipher');
};
export const AESEncryptionKey = { generate: nativeOnly, import: nativeOnly };
export const AESSealedData = { fromCombined: nativeOnly };
export const aesEncryptAsync = nativeOnly;
export const aesDecryptAsync = nativeOnly;
