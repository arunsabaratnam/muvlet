import assert from 'node:assert/strict';
import { before, test } from 'node:test';

import { api, createUser, latestCode, templatesReady, uniqueEmail } from './local.ts';

before(templatesReady);

test('email sign-up sends an 8-digit code that confirms the account', async () => {
  const email = uniqueEmail('signup');
  const signUp = await api('/auth/v1/signup', {
    method: 'POST',
    key: 'publishable',
    body: { email, password: 'correct-horse-9' },
  });
  assert.equal(signUp.status, 200);
  assert.equal(signUp.json.access_token, undefined); // no session before the code
  const code = await latestCode(email);
  assert.match(code, /^\d{8}$/);
  const verify = await api('/auth/v1/verify', {
    method: 'POST',
    key: 'publishable',
    body: { type: 'signup', email, token: code },
  });
  assert.equal(verify.status, 200);
  assert.ok(verify.json.access_token);
});

test('password reset sends an 8-digit code that signs the person in', async () => {
  const email = uniqueEmail('reset');
  await createUser(email, 'correct-horse-9');
  const recover = await api('/auth/v1/recover', { method: 'POST', key: 'publishable', body: { email } });
  assert.equal(recover.status, 200);
  const code = await latestCode(email);
  assert.match(code, /^\d{8}$/);
  const verify = await api('/auth/v1/verify', {
    method: 'POST',
    key: 'publishable',
    body: { type: 'recovery', email, token: code },
  });
  assert.equal(verify.status, 200);
  assert.ok(verify.json.access_token);
});

test('passwords under 8 characters are refused', async () => {
  const signUp = await api('/auth/v1/signup', {
    method: 'POST',
    key: 'publishable',
    body: { email: uniqueEmail('short'), password: 'abc1234' },
  });
  assert.equal(signUp.status, 422);
});

test('sessions are signed with ES256', async () => {
  const { token } = await createUser(uniqueEmail('es256'), 'correct-horse-9');
  const header = JSON.parse(Buffer.from(token.split('.')[0], 'base64url').toString());
  assert.equal(header.alg, 'ES256');
});
