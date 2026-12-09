import assert from 'node:assert/strict';
import { test } from 'node:test';

import { api, createUser, uniqueEmail } from './local.ts';

/** A logged meal as the phone pushes it (the plan's shared contract). */
const change = (id: string) => ({
  kind: 'log_entry',
  id,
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
      per100g: { calories: 250 },
      calories: 123.4,
      protein: 0.30000000000000004,
      carbs: 28,
      fat: 2,
      fruit_veg_grams: 0,
      extra: false,
    },
  ],
});

const fromZero = { after_version: 0, after_kind: '', after_id: '', page: 500 };

test('a person can push and pull through the API', async () => {
  const { token } = await createUser(uniqueEmail('sync'), 'correct-horse-9');
  const push = await api('/rest/v1/rpc/sync_push', { method: 'POST', key: 'publishable', token, body: { changes: [change('e1')] } });
  assert.equal(push.status, 200);
  assert.equal(push.json.results[0].status, 'applied');
  const pull = await api('/rest/v1/rpc/sync_pull', { method: 'POST', key: 'publishable', token, body: fromZero });
  assert.equal(pull.status, 200);
  const { version, ...pulled } = pull.json.changes[0];
  assert.equal(version, 1);
  assert.deepEqual(pulled, change('e1')); // exactly what was pushed, doubles included
});

test('writing a synced table directly is refused', async () => {
  const { id, token } = await createUser(uniqueEmail('direct'), 'correct-horse-9');
  const write = await api('/rest/v1/log_entry', {
    method: 'POST',
    key: 'publishable',
    token,
    body: {
      user_id: id,
      id: 'direct',
      version: 1,
      day: '2026-12-01',
      slot: 'lunch',
      time: '12:30',
      name: 'X',
      created_at: '2026-12-01T09:00:00.000Z',
      updated_at: '2026-12-01T09:00:00.000Z',
    },
  });
  assert.ok(write.status >= 400, `a direct write got ${write.status}`);
  const read = await api(`/rest/v1/log_entry?user_id=eq.${id}&select=id`, { key: 'secret' });
  assert.equal(read.status, 200);
  assert.deepEqual(read.json, []);
});

test('anon cannot call the sync functions', async () => {
  const push = await api('/rest/v1/rpc/sync_push', { method: 'POST', key: 'publishable', body: { changes: [] } });
  assert.equal(push.status, 401);
  const pull = await api('/rest/v1/rpc/sync_pull', { method: 'POST', key: 'publishable', body: fromZero });
  assert.equal(pull.status, 401);
});

test('a malformed push is a 400', async () => {
  const { token } = await createUser(uniqueEmail('malformed'), 'correct-horse-9');
  const push = await api('/rest/v1/rpc/sync_push', { method: 'POST', key: 'publishable', token, body: { changes: {} } });
  assert.equal(push.status, 400);
  assert.match(push.json.message, /^sync_push: /);
});
