import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';

import { useOnboardingFinished } from '@/features/onboarding/finished';

import { useAuth } from './auth-provider';
import { routesFor } from './gate';

/** Lifts the splash screen once the first real screen is ready. */
function HideSplash() {
  useEffect(() => {
    SplashScreen.hideAsync();
  }, []);
  return null;
}

/**
 * Every top-level screen, behind one gate (sign-in-required design). What's open follows only
 * from the session, consent and whether onboarding finished here; when the screen someone is on
 * closes, they land on the first open one, in this order. Nothing renders, and the splash stays
 * up, until the session is known, so Welcome never flashes.
 */
export function RootStack() {
  const auth = useAuth();
  const { finished } = useOnboardingFinished();
  if (auth.status === 'loading') return null;
  const open = routesFor(auth, finished);

  return (
    <>
      <HideSplash />
      <StatusBar style="dark" />
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Protected guard={open.welcome}>
          <Stack.Screen name="index" />
        </Stack.Protected>
        <Stack.Protected guard={open.app}>
          <Stack.Screen name="(tabs)" />
          {/* Logging food covers the tabs, and closes back to where it was opened. */}
          <Stack.Screen name="log" options={{ presentation: 'modal' }} />
          {/* The workout in progress covers everything; Minimise closes it, a swipe doesn't. */}
          <Stack.Screen name="workout" options={{ presentation: 'fullScreenModal', gestureEnabled: false }} />
          {/* A badge's moment covers everything, tab bar included. */}
          <Stack.Screen name="badge/[id]" options={{ presentation: 'fullScreenModal', animation: 'fade' }} />
        </Stack.Protected>
        <Stack.Protected guard={open.onboarding}>
          <Stack.Screen name="onboarding" />
        </Stack.Protected>
        {/* Asked once signed in, before anything else; it can't be swiped away. */}
        <Stack.Protected guard={open.consent}>
          <Stack.Screen name="consent" options={{ gestureEnabled: false }} />
        </Stack.Protected>
        {/* Sign in and Forgot password; after a reset code, only the new password (sign-in/_layout). */}
        <Stack.Protected guard={open.signIn || open.newPassword}>
          <Stack.Screen name="sign-in" />
        </Stack.Protected>
        {/* Open to everyone: they're linked from Save your plan and the sign-up form. */}
        <Stack.Screen name="privacy" />
        <Stack.Screen name="credits" />
        <Stack.Screen name="terms" />
      </Stack>
    </>
  );
}
