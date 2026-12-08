import { installWebCrypto } from './web-crypto';

test("leaves a runtime's own Web Crypto alone", () => {
  const getRandomValues = () => null;
  const subtle = { digest: () => null };
  const own = { getRandomValues, subtle };
  const scope: { crypto?: unknown } = { crypto: own };
  installWebCrypto(scope);
  expect(scope.crypto).toBe(own);
  expect(own.getRandomValues).toBe(getRandomValues);
  expect(own.subtle).toBe(subtle);
});

test('offers SHA-256 only, so nothing quietly gets a weaker hash', async () => {
  const scope: { crypto?: { subtle?: { digest(algorithm: string, data: Uint8Array): Promise<ArrayBuffer> } } } = {};
  installWebCrypto(scope);
  await expect(scope.crypto?.subtle?.digest('SHA-1', new Uint8Array([1]))).rejects.toThrow('SHA-256');
});
