import { generateKeyPairSync, verify } from 'node:crypto';

import { appleClientSecret } from './client-secret';

test('makes an ES256 JWT for Apple that lasts 180 days and verifies with the key', () => {
  // PEM strings, not KeyObjects: Jest's sandbox doesn't recognise KeyObjects made outside it.
  const { privateKey, publicKey } = generateKeyPairSync('ec', {
    namedCurve: 'P-256',
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
    publicKeyEncoding: { type: 'spki', format: 'pem' },
  });
  const jwt = appleClientSecret({
    teamId: 'TEAM123456',
    keyId: 'KEY1234567',
    servicesId: 'com.muvlet.app.web',
    privateKeyPem: privateKey,
    now: new Date('2026-12-09T00:00:00Z'),
  });
  const [header, payload, signature] = jwt.split('.');
  expect(JSON.parse(Buffer.from(header, 'base64url').toString())).toEqual({ alg: 'ES256', kid: 'KEY1234567' });
  expect(JSON.parse(Buffer.from(payload, 'base64url').toString())).toEqual({
    iss: 'TEAM123456',
    iat: 1796774400,
    exp: 1796774400 + 180 * 86400,
    aud: 'https://appleid.apple.com',
    sub: 'com.muvlet.app.web',
  });
  expect(
    verify(
      'sha256',
      Buffer.from(`${header}.${payload}`),
      { key: publicKey, dsaEncoding: 'ieee-p1363' },
      Buffer.from(signature, 'base64url'),
    ),
  ).toBe(true);
});
