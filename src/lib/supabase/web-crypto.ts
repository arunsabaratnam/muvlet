import { CryptoDigestAlgorithm, digest, getRandomValues } from 'expo-crypto';

type Data = Parameters<typeof digest>[1];
type WebCrypto = {
  getRandomValues?: unknown;
  subtle?: { digest?: unknown };
};

async function sha256Only(algorithm: string | { name: string }, data: Data): Promise<ArrayBuffer> {
  const name = typeof algorithm === 'string' ? algorithm : algorithm.name;
  if (name.toUpperCase() !== 'SHA-256') throw new Error(`Only SHA-256 is available here, not ${name}`);
  return digest(CryptoDigestAlgorithm.SHA256, data);
}

/**
 * Hermes, the phone's JavaScript engine, has no Web Crypto, so supabase-js would send a "plain" PKCE
 * challenge and make its verifier with Math.random. This fills in the two calls it uses (secure
 * random bytes and SHA-256) from expo-crypto, so PKCE uses S256 as RFC 7636 asks. Whatever the
 * runtime already has is left alone.
 */
export function installWebCrypto(scope: { crypto?: unknown } = globalThis as { crypto?: unknown }): void {
  const crypto = (scope.crypto ?? {}) as WebCrypto;
  if (typeof crypto.getRandomValues !== 'function') crypto.getRandomValues = getRandomValues;
  if (crypto.subtle === undefined) crypto.subtle = { digest: sha256Only };
  if (scope.crypto !== crypto) scope.crypto = crypto;
}
