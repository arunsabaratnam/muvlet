import assert from 'node:assert/strict';
import { test } from 'node:test';

import { api, createUser, stack, uniqueEmail } from './local.ts';

/** A logged meal with one food, as the phone pushes it. */
const meal = {
  kind: 'log_entry',
  id: 'e1',
  updated_at: '2026-12-01T10:00:00.000Z',
  deleted_at: null,
  data: {
    day: '2026-12-01',
    slot: 'lunch',
    time: '12:30',
    name: 'Toast',
    photo_uri: null,
    saved_meal_id: null,
    servings: null,
    portion: 1,
    created_at: '2026-12-01T09:00:00.000Z',
  },
  items: [
    {
      id: 'f1',
      position: 0,
      food_id: null,
      name: 'Bread',
      grams: 60,
      amount_label: '2 slices',
      per100g: null,
      calories: 150,
      protein: 5,
      carbs: 28,
      fat: 2,
      fruit_veg_grams: 0,
      extra: false,
    },
  ],
};

/** A person with one synced meal: their id and token. */
async function personWithData(tag: string) {
  const person = await createUser(uniqueEmail(tag), 'correct-horse-9');
  const push = await api('/rest/v1/rpc/sync_push', {
    method: 'POST',
    key: 'publishable',
    token: person.token,
    body: { changes: [meal] },
  });
  assert.equal(push.json.results[0].status, 'applied');
  return person;
}

const deleteAccount = (token?: string, method = 'POST') =>
  api('/functions/v1/delete-account', { method, key: 'publishable', token });

test('deleting an account removes the person and everything synced', async () => {
  const { id, token } = await personWithData('delete');
  const deleted = await deleteAccount(token);
  assert.equal(deleted.status, 200);
  assert.deepEqual(deleted.json, { deleted: true });
  assert.equal((await api(`/auth/v1/admin/users/${id}`, { key: 'secret' })).status, 404);
  for (const table of ['log_entry', 'log_item', 'profiles', 'sync_state']) {
    const rows = await api(`/rest/v1/${table}?user_id=eq.${id}&select=user_id`, { key: 'secret' });
    assert.equal(rows.status, 200, table);
    assert.deepEqual(rows.json, [], table);
  }
});

test('the same token afterwards: deleting again is fine, syncing says no_account', async () => {
  const { token } = await personWithData('again');
  assert.equal((await deleteAccount(token)).status, 200);
  const again = await deleteAccount(token); // the access token stays valid for up to an hour
  assert.equal(again.status, 200);
  assert.deepEqual(again.json, { deleted: true });
  const push = await api('/rest/v1/rpc/sync_push', { method: 'POST', key: 'publishable', token, body: { changes: [] } });
  assert.equal(push.status, 404);
  assert.equal(push.json.message, 'no_account');
  const pull = await api('/rest/v1/rpc/sync_pull', {
    method: 'POST',
    key: 'publishable',
    token,
    body: { after_version: 0, after_kind: '', after_id: '', page: 500 },
  });
  assert.equal(pull.status, 404);
  assert.equal(pull.json.message, 'no_account');
});

test('without a token it is refused', async () => {
  assert.equal((await deleteAccount()).status, 401);
});

test('only POST', async () => {
  const { token } = await createUser(uniqueEmail('get'), 'correct-horse-9');
  assert.equal((await deleteAccount(token, 'GET')).status, 405);
});

// The web deletion page calls this from a browser (Google Play's account deletion link).
test('a browser preflight is allowed', async () => {
  const response = await fetch(`${stack().url}/functions/v1/delete-account`, {
    method: 'OPTIONS',
    headers: {
      Origin: 'https://muvlet.example',
      'Access-Control-Request-Method': 'POST',
      'Access-Control-Request-Headers': 'authorization, apikey, content-type, x-client-info',
    },
  });
  // The function answers 204; a gateway in front may answer the preflight itself with 200.
  assert.ok([200, 204].includes(response.status), `preflight got ${response.status}`);
  assert.equal(response.headers.get('access-control-allow-origin'), '*');
  const allowed = response.headers.get('access-control-allow-headers') ?? '';
  for (const header of ['authorization', 'apikey', 'content-type', 'x-client-info']) assert.match(allowed, new RegExp(header));
  assert.match(response.headers.get('access-control-allow-methods') ?? '', /POST/);
});

test('replies carry CORS headers', async () => {
  const { url, publishableKey } = stack();
  const { token } = await createUser(uniqueEmail('cors'), 'correct-horse-9');
  const response = await fetch(`${url}/functions/v1/delete-account`, {
    method: 'POST',
    headers: { apikey: publishableKey, Authorization: `Bearer ${token}`, Origin: 'https://muvlet.example' },
  });
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('access-control-allow-origin'), '*');
});
