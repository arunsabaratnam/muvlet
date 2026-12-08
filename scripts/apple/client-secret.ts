import { createPrivateKey, sign } from 'node:crypto';

/** Apple takes client secrets for at most six months (spec §14: a calendar reminder renews it). */
const LIFETIME_SECONDS = 180 * 86400;

type Options = {
  /** The Apple Developer Team ID. */
  teamId: string;
  /** The ID of the Sign in with Apple key the .p8 file belongs to. */
  keyId: string;
  /** The Services ID used for Apple's web sign-in (Android and the web deletion page). */
  servicesId: string;
  /** The .p8 file's contents. */
  privateKeyPem: string;
  now?: Date;
};

const base64url = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url');

/** The client secret Supabase needs for Sign in with Apple's web flow: a JWT signed with the .p8 key. */
export function appleClientSecret({ teamId, keyId, servicesId, privateKeyPem, now = new Date() }: Options) {
  const iat = Math.floor(now.getTime() / 1000);
  const unsigned = `${base64url({ alg: 'ES256', kid: keyId })}.${base64url({
    iss: teamId,
    iat,
    exp: iat + LIFETIME_SECONDS,
    aud: 'https://appleid.apple.com',
    sub: servicesId,
  })}`;
  const signature = sign('sha256', Buffer.from(unsigned), {
    key: createPrivateKey(privateKeyPem),
    dsaEncoding: 'ieee-p1363',
  });
  return `${unsigned}.${signature.toString('base64url')}`;
}
