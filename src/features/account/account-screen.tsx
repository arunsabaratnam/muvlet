import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Button, Sheet } from '@/components/ui';
import { colors, fonts } from '@/constants/theme';
import { TextButton } from '@/features/onboarding/controls';
import { useBusy } from '@/lib/use-busy';

import { AuthFrame, authText } from './auth-frame';
import { useAuth } from './auth-provider';
import { ERROR_TEXT } from './errors';
import { SignInOptions } from './sign-in-options';

/** Back to where Account was opened from, or Today. */
const leave = () => (router.canGoBack() ? router.back() : router.replace('/today'));

/**
 * Who's signed in, and signing out or deleting the account (spec §12, D12, D13). A guest is
 * offered an account; a session that ended by itself is offered Sign in.
 */
export function AccountScreen() {
  const auth = useAuth();

  return (
    <AuthFrame title="Account">
      {auth.status === 'signedIn' ? (
        <SignedIn name={auth.user.name} email={auth.user.email} />
      ) : auth.status === 'expired' ? (
        <>
          <Text style={authText.body}>
            {auth.email ? `You've been signed out of ${auth.email}.` : "You've been signed out."} Sign in again to
            keep your account up to date.
          </Text>
          <Button title="Sign in" onPress={() => router.push('/sign-in')} />
        </>
      ) : auth.status === 'guest' ? (
        <>
          <Text style={authText.body}>Create an account to back up your data</Text>
          <SignInOptions
            consentRequired
            // Signed in here, the screen shows the account.
            onSignedIn={() => {}}
            onEmail={() => router.push({ pathname: '/onboarding/sign-up', params: { consent: '1', from: 'account' } })}
          />
          <Text accessibilityRole="link" onPress={() => router.push('/sign-in')} style={authText.link}>
            I already have an account
          </Text>
        </>
      ) : null}
      {/* A guest already has it beside the consent box. */}
      {auth.status !== 'guest' ? (
        <Text accessibilityRole="link" onPress={() => router.push('/privacy')} style={authText.link}>
          Privacy Policy
        </Text>
      ) : null}
    </AuthFrame>
  );
}

function SignedIn({ name, email }: { name: string | null; email: string | null }) {
  const auth = useAuth();
  const { busy, run } = useBusy();
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState('');

  const signOut = () =>
    run(async () => {
      // Until sync exists, signing out keeps everything on this phone (spec D12).
      await auth.signOut();
      leave();
    });

  const deleteAccount = () =>
    run(async () => {
      setError('');
      const result = await auth.deleteAccount();
      if (!result.ok) return setError(ERROR_TEXT[result.error]);
      setConfirming(false);
      leave();
    });

  return (
    <>
      <View style={styles.card}>
        {name ? <Text style={styles.name}>{name}</Text> : null}
        <Text style={styles.email}>{email}</Text>
      </View>
      <Button title="Sign out" variant="secondary" disabled={busy} onPress={signOut} />
      {/* Apart from the rest, and plainly destructive; it asks first. */}
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ disabled: busy }}
        disabled={busy}
        onPress={() => setConfirming(true)}
        style={styles.delete}>
        <Text style={styles.deleteText}>Delete account</Text>
      </Pressable>
      <Sheet
        visible={confirming}
        onClose={() => !busy && setConfirming(false)}
        header={
          <Text accessibilityRole="header" style={styles.sheetTitle}>
            Delete your account?
          </Text>
        }>
        <View style={styles.sheet}>
          <Text style={authText.body}>
            This deletes your account and everything backed up to it. It can&apos;t be undone.
          </Text>
          {error ? (
            <Text accessibilityLiveRegion="polite" style={authText.error}>
              {error}
            </Text>
          ) : null}
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ disabled: busy }}
            disabled={busy}
            onPress={deleteAccount}
            style={styles.delete}>
            <Text style={styles.deleteText}>Delete my account</Text>
          </Pressable>
          <TextButton title="Keep my account" onPress={() => setConfirming(false)} />
        </View>
      </Sheet>
    </>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: 4,
    padding: 18,
    borderRadius: 20,
    backgroundColor: colors.surface,
  },
  name: {
    fontFamily: fonts.bodyExtraBold,
    fontSize: 18,
    color: colors.text,
  },
  email: {
    fontFamily: fonts.bodySemiBold,
    fontSize: 15,
    color: colors.textMuted,
  },
  delete: {
    alignSelf: 'center',
    paddingVertical: 12,
    paddingHorizontal: 16,
  },
  deleteText: {
    fontFamily: fonts.bodyExtraBold,
    fontSize: 16,
    color: colors.danger,
  },
  sheet: {
    gap: 12,
    paddingHorizontal: 22,
    paddingBottom: 8,
  },
  sheetTitle: {
    paddingHorizontal: 22,
    fontFamily: fonts.headingHeavy,
    fontSize: 22,
    color: colors.text,
  },
});
