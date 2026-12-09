import assert from 'node:assert/strict';
import { before, test } from 'node:test';

import { createClient } from '@supabase/supabase-js';

import { createAuthClient } from '../../../src/lib/auth/supabase-auth.ts';
import { api, createUser, latestCode, stack, templatesReady, uniqueEmail } from './local.ts';

before(templatesReady);

/** The app's auth client against the local stack, keeping its session in memory. */
function app() {
  const { url, publishableKey } = stack();
  const supabase = createClient(url, publishableKey, { auth: { persistSession: false, autoRefreshToken: false } });
  return { supabase, auth: createAuthClient(supabase) };
}

test('sign up, then the emailed code signs the person in', async () => {
  const { auth } = app();
  const email = uniqueEmail('app-signup');
  assert.deepEqual(await auth.signUp(email, 'correct-horse-9', 'Ada'), { ok: true });
  assert.deepEqual(await auth.getSession(), { status: 'none' }); // no session before the code
  assert.deepEqual(await auth.verifyCode(email, await latestCode(email), 'signup'), { ok: true });
  const read = await auth.getSession();
  assert.equal(read.status, 'session');
  assert.equal(read.status === 'session' && read.session.user.email, email);
  assert.equal(read.status === 'session' && read.session.user.name, 'Ada');
});

test('the same email again is email_taken', async () => {
  const email = uniqueEmail('app-taken');
  await createUser(email, 'correct-horse-9');
  assert.deepEqual(await app().auth.signUp(email, 'another-horse-9', null), { ok: false, error: 'email_taken' });
});

test('a wrong code is invalid_code', async () => {
  const { auth } = app();
  const email = uniqueEmail('app-wrongcode');
  await auth.signUp(email, 'correct-horse-9', null);
  await latestCode(email); // let the real one arrive first
  assert.deepEqual(await auth.verifyCode(email, '00000000', 'signup'), { ok: false, error: 'invalid_code' });
});

test('a short password is weak_password', async () => {
  assert.deepEqual(await app().auth.signUp(uniqueEmail('app-short'), 'abc1234', null), {
    ok: false,
    error: 'weak_password',
  });
});

test('a wrong password is invalid_credentials', async () => {
  const email = uniqueEmail('app-wrongpw');
  await createUser(email, 'correct-horse-9');
  assert.deepEqual(await app().auth.signIn(email, 'wrong-horse-9'), { ok: false, error: 'invalid_credentials' });
});

test('forgot password: the code signs in, and a new password works', async () => {
  const email = uniqueEmail('app-forgot');
  await createUser(email, 'correct-horse-9');
  const { auth } = app();
  assert.deepEqual(await auth.sendCode(email, 'recovery'), { ok: true });
  assert.deepEqual(await auth.verifyCode(email, await latestCode(email), 'recovery'), { ok: true });
  assert.deepEqual(await auth.setPassword('brand-new-horse-9'), { ok: true });
  await auth.signOut();
  assert.deepEqual(await auth.getSession(), { status: 'none' });
  assert.deepEqual(await auth.signIn(email, 'brand-new-horse-9'), { ok: true });
});

test('consent is recorded on the profile', async () => {
  const email = uniqueEmail('app-consent');
  await createUser(email, 'correct-horse-9');
  const { auth } = app();
  await auth.signIn(email, 'correct-horse-9');
  assert.equal(await auth.consentVersion(), null);
  assert.deepEqual(await auth.recordConsent(1), { ok: true });
  assert.equal(await auth.consentVersion(), 1);
});

test('deleting the account removes the person', async () => {
  const email = uniqueEmail('app-delete');
  const { id } = await createUser(email, 'correct-horse-9');
  const { auth } = app();
  await auth.signIn(email, 'correct-horse-9');
  assert.deepEqual(await auth.deleteAccount(), { ok: true });
  assert.deepEqual(await auth.getSession(), { status: 'none' });
  assert.equal((await api(`/auth/v1/admin/users/${id}`, { key: 'secret' })).status, 404);
});

test('signing out on this phone leaves other sessions alone', async () => {
  const email = uniqueEmail('app-local');
  await createUser(email, 'correct-horse-9');
  const phone = app();
  const laptop = app();
  await phone.auth.signIn(email, 'correct-horse-9');
  await laptop.auth.signIn(email, 'correct-horse-9');
  await phone.auth.signOut();
  const refreshed = await laptop.supabase.auth.refreshSession();
  assert.equal(refreshed.error, null);
  assert.equal(refreshed.data.session?.user.email, email);
});
