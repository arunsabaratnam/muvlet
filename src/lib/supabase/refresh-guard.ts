type Fetch = typeof globalThis.fetch;

const DEFAULT_WAIT_MS = 60_000;

// Spelled out, not Parameters<Fetch>: runtimes order fetch's overloads differently.
const isRefresh = (input: string | URL | Request) => {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
  return url.includes('/auth/v1/token') && url.includes('grant_type=refresh_token');
};

/** Retry-After in seconds, or a minute if it's missing or a date. */
function waitFor(response: Response) {
  const seconds = Number(response.headers.get('Retry-After'));
  return Number.isFinite(seconds) && seconds > 0 ? seconds * 1000 : DEFAULT_WAIT_MS;
}

const rateLimited = () => new TypeError('Token refresh is rate limited; trying again later');

/**
 * A fetch for supabase-js that keeps a rate-limited token refresh from signing anyone out.
 * supabase-js ends the session on any refused refresh once the access token has expired, a 429
 * included, and the /token limit is per IP, which a campus shares (spec D7). Here a 429 on a
 * refresh reads as "couldn't reach Supabase", which keeps the session to try again, and refreshes
 * wait on the phone until Retry-After (or a minute) so the retries don't add to the limit.
 * A 429 on anything else, signing in included, is passed on as it was.
 */
export function refreshRateLimitGuard(fetch: Fetch, now: () => number = Date.now): Fetch {
  let waitUntil = 0;
  return async (input, init) => {
    const refresh = isRefresh(input);
    if (refresh && now() < waitUntil) throw rateLimited();
    // A URL goes on as its text: not every runtime's fetch types accept a URL object.
    const response = await fetch(input instanceof URL ? input.href : input, init);
    if (refresh && response.status === 429) {
      waitUntil = now() + waitFor(response);
      throw rateLimited();
    }
    return response;
  };
}
