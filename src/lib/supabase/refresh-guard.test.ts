import { refreshRateLimitGuard } from './refresh-guard';

const REFRESH = 'http://127.0.0.1:54321/auth/v1/token?grant_type=refresh_token';
const PASSWORD = 'http://127.0.0.1:54321/auth/v1/token?grant_type=password';
const reply = (status: number, headers: Record<string, string> = {}) =>
  ({ ok: status < 300, status, headers: { get: (name: string) => headers[name.toLowerCase()] ?? null } }) as unknown as Response;

function setup(answer: Response) {
  let clock = 0;
  const network = jest.fn(async () => answer);
  const guarded = refreshRateLimitGuard(network, () => clock);
  return { guarded, network, tick: (ms: number) => void (clock += ms) };
}

test('a 429 on a token refresh reads as unreachable, so the session is kept for a retry', async () => {
  const { guarded } = setup(reply(429));
  await expect(guarded(REFRESH, { method: 'POST' })).rejects.toThrow(TypeError);
});

test('after a 429, refreshes wait on the phone until Retry-After has passed', async () => {
  const { guarded, network, tick } = setup(reply(429, { 'retry-after': '120' }));
  await expect(guarded(REFRESH)).rejects.toThrow(TypeError);
  tick(119_000);
  await expect(guarded(REFRESH)).rejects.toThrow(TypeError);
  expect(network).toHaveBeenCalledTimes(1);
  tick(1_000);
  await expect(guarded(REFRESH)).rejects.toThrow(TypeError);
  expect(network).toHaveBeenCalledTimes(2);
});

test('with no Retry-After, refreshes wait a minute', async () => {
  const { guarded, network, tick } = setup(reply(429));
  await expect(guarded(REFRESH)).rejects.toThrow(TypeError);
  tick(59_000);
  await expect(guarded(REFRESH)).rejects.toThrow(TypeError);
  expect(network).toHaveBeenCalledTimes(1);
  tick(1_000);
  await guarded(REFRESH).catch(() => {});
  expect(network).toHaveBeenCalledTimes(2);
});

test('a 429 on signing in is passed on, so the person is told to wait', async () => {
  const { guarded, network } = setup(reply(429));
  expect((await guarded(PASSWORD, { method: 'POST' })).status).toBe(429);
  expect((await guarded(PASSWORD, { method: 'POST' })).status).toBe(429);
  expect(network).toHaveBeenCalledTimes(2);
});

test('other answers pass through untouched', async () => {
  const { guarded } = setup(reply(400));
  expect((await guarded(REFRESH)).status).toBe(400);
});
