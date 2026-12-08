import { execSync } from 'node:child_process';

/** The local Supabase stack these tests talk to. */
export type Stack = { url: string; publishableKey: string; secretKey: string; mailUrl: string };

let cached: Stack | null = null;

/** The running local stack's URL and keys, read once from `supabase status`. */
export function stack(): Stack {
  if (cached) return cached;
  const raw = execSync('npx supabase status -o json', { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  const status = JSON.parse(raw.slice(raw.indexOf('{')));
  cached = {
    url: status.API_URL,
    publishableKey: status.PUBLISHABLE_KEY ?? status.ANON_KEY,
    secretKey: status.SECRET_KEY ?? status.SERVICE_ROLE_KEY,
    mailUrl: status.MAILPIT_URL ?? status.INBUCKET_URL ?? 'http://127.0.0.1:54324',
  };
  return cached;
}

type ApiOptions = { method?: string; key: 'publishable' | 'secret'; token?: string; body?: unknown };

/** Calls the stack's API. The key always goes in `apikey`; a person's token, if given, is the bearer. */
export async function api(path: string, opts: ApiOptions): Promise<{ status: number; json: any }> {
  const { url, publishableKey, secretKey } = stack();
  const headers: Record<string, string> = { apikey: opts.key === 'secret' ? secretKey : publishableKey };
  if (opts.token) headers.Authorization = `Bearer ${opts.token}`;
  if (opts.body !== undefined) headers['Content-Type'] = 'application/json';
  const response = await fetch(url + path, {
    method: opts.method ?? 'GET',
    headers,
    body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
  });
  const text = await response.text();
  let json: any = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = text;
  }
  return { status: response.status, json };
}

/** An address no other test run uses. */
export function uniqueEmail(tag: string): string {
  return `${tag}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.com`;
}

/**
 * The code in the newest email to this address, waiting up to 5 s for it to arrive. Any run of 6
 * to 10 digits counts, so a test can tell a 6-digit code from an 8-digit one.
 */
export async function latestCode(email: string): Promise<string> {
  const { mailUrl } = stack();
  for (let attempt = 0; attempt < 25; attempt++) {
    const search = await fetch(`${mailUrl}/api/v1/search?query=${encodeURIComponent(`to:"${email}"`)}`);
    const id = (await search.json()).messages?.[0]?.ID;
    if (id) {
      const message = await (await fetch(`${mailUrl}/api/v1/message/${id}`)).json();
      const code = `${message.Text ?? ''} ${message.HTML ?? ''}`.match(/\b(\d{6,10})\b/)?.[1];
      if (code) return code;
    }
    await sleep(200);
  }
  throw new Error(`No code arrived for ${email}`);
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Waits until Auth sends muvlet's own email templates. It loads them a few seconds after the stack
 * starts, and emails sent before then use Supabase's defaults, which carry a link and no code.
 */
export async function templatesReady(): Promise<void> {
  const { mailUrl } = stack();
  for (let attempt = 0; attempt < 30; attempt++) {
    const email = uniqueEmail('ready');
    await api('/auth/v1/signup', { method: 'POST', key: 'publishable', body: { email, password: 'correct-horse-9' } });
    for (let poll = 0; poll < 10; poll++) {
      const search = await fetch(`${mailUrl}/api/v1/search?query=${encodeURIComponent(`to:"${email}"`)}`);
      const message = (await search.json()).messages?.[0];
      if (message) {
        if (message.Subject === 'Your muvlet code') return;
        break;
      }
      await sleep(200);
    }
    await sleep(1000);
  }
  throw new Error('Auth never loaded the email templates');
}

/** A confirmed person with this password, signed in: their id and access token. */
export async function createUser(email: string, password: string): Promise<{ id: string; token: string }> {
  const created = await api('/auth/v1/admin/users', {
    method: 'POST',
    key: 'secret',
    body: { email, password, email_confirm: true },
  });
  if (created.status !== 200) throw new Error(`createUser: ${created.status} ${JSON.stringify(created.json)}`);
  const session = await api('/auth/v1/token?grant_type=password', {
    method: 'POST',
    key: 'publishable',
    body: { email, password },
  });
  if (session.status !== 200) throw new Error(`sign-in: ${session.status} ${JSON.stringify(session.json)}`);
  return { id: created.json.id, token: session.json.access_token };
}
