/**
 * Prints a new client secret for Sign in with Apple, valid for 180 days. Paste it into Supabase
 * (Authentication → Sign In / Providers → Apple → Secret Key) and set a reminder to renew it.
 *
 *   node scripts/apple-client-secret.ts <teamId> <keyId> <servicesId> <path/to/AuthKey.p8>
 *
 * The .p8 key, Key ID, Team ID and Services ID live in the team vault (spec §14).
 */
import { readFileSync } from 'node:fs';

import { appleClientSecret } from './apple/client-secret.ts';

const [teamId, keyId, servicesId, keyPath] = process.argv.slice(2);
if (!teamId || !keyId || !servicesId || !keyPath) {
  console.error('Usage: node scripts/apple-client-secret.ts <teamId> <keyId> <servicesId> <path/to/AuthKey.p8>');
  process.exit(1);
}
console.log(appleClientSecret({ teamId, keyId, servicesId, privateKeyPem: readFileSync(keyPath, 'utf8') }));
