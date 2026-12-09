/**
 * Apple and Google sign-in on the phone, handing back an ID token for Supabase (spec D5, D8).
 *
 * Each sign-in makes a fresh nonce: Apple or Google gets its SHA-256, which they put in the ID
 * token, and Supabase gets the raw one and checks it hashes to the same. That ties the token to
 * this sign-in, so a captured token can't be replayed.
 */
import * as AppleAuthentication from 'expo-apple-authentication';
import * as Crypto from 'expo-crypto';
import { Platform } from 'react-native';
import {
  GoogleOneTapSignIn,
  isCancelledResponse,
  isNoSavedCredentialFoundResponse,
  isSuccessResponse,
} from 'react-native-nitro-google-signin';

import { env } from '@/lib/env';

export type IdToken = { token: string; rawNonce: string; name: string | null };
export type NativeSignIn = {
  /** iPhone only: Android offers Google (sign-in-required design). */
  apple(): Promise<IdToken | 'cancelled'>;
  google(): Promise<IdToken | 'cancelled'>;
};

const toHex = (bytes: Uint8Array) => Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');

/** 32 random bytes as hex, kept for Supabase, and their SHA-256 for Apple or Google. */
export async function makeNonce(): Promise<{ raw: string; hashed: string }> {
  const raw = toHex(Crypto.getRandomBytes(32));
  const hashed = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, raw);
  return { raw, hashed };
}

export function nativeSignInFor(os: string): NativeSignIn {
  return {
    async apple() {
      if (os !== 'ios') throw new Error('Sign in with Apple is offered only on iPhone');
      const { raw, hashed } = await makeNonce();
      try {
        const credential = await AppleAuthentication.signInAsync({
          requestedScopes: [
            AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
            AppleAuthentication.AppleAuthenticationScope.EMAIL,
          ],
          nonce: hashed,
        });
        if (!credential.identityToken) throw new Error('Apple returned no identity token');
        // Apple shares the name only on the first sign-in; after that these are null.
        const name =
          [credential.fullName?.givenName, credential.fullName?.familyName].filter(Boolean).join(' ') || null;
        return { token: credential.identityToken, rawNonce: raw, name };
      } catch (error) {
        if ((error as { code?: string }).code === 'ERR_REQUEST_CANCELED') return 'cancelled';
        throw error;
      }
    },

    async google() {
      const { googleWebClientId, googleIosClientId } = env();
      if (!googleWebClientId) {
        throw new Error('Google sign-in is not set up: EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID is missing');
      }
      const { raw, hashed } = await makeNonce();
      // Configured before every sign-in, so each one carries its own nonce. Left out, the
      // library would make one up, and there'd be no raw copy to give Supabase.
      GoogleOneTapSignIn.configure({ webClientId: googleWebClientId, iosClientId: googleIosClientId, nonce: hashed });
      let response = await GoogleOneTapSignIn.signIn();
      if (isNoSavedCredentialFoundResponse(response)) response = await GoogleOneTapSignIn.createAccount();
      if (isCancelledResponse(response) || !isSuccessResponse(response)) return 'cancelled';
      return { token: response.data.idToken, rawNonce: raw, name: response.data.user.name ?? null };
    },
  };
}

export const nativeSignIn: NativeSignIn = nativeSignInFor(Platform.OS);
