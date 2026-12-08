import {
  BricolageGrotesque_700Bold,
  BricolageGrotesque_800ExtraBold,
} from '@expo-google-fonts/bricolage-grotesque';
import {
  Figtree_400Regular,
  Figtree_500Medium,
  Figtree_600SemiBold,
  Figtree_700Bold,
  Figtree_800ExtraBold,
} from '@expo-google-fonts/figtree';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';

import { AuthProvider } from '@/features/account/auth-provider';
import { FoodsProvider } from '@/features/nutrition/foods/provider';
import { FoodLogProvider } from '@/features/nutrition/log/store';
import { NutritionSettingsProvider } from '@/features/nutrition/settings-store';
import { OnboardingFinishedProvider } from '@/features/onboarding/finished';
import { CoachFiles, useLoadCoachFiles } from '@/features/welcome/coach';
import { DbProvider } from '@/lib/db/provider';

SplashScreen.preventAutoHideAsync();

/** Lifts the splash screen once everything above it has loaded. */
function HideSplash() {
  useEffect(() => {
    SplashScreen.hideAsync();
  }, []);
  return null;
}

export default function RootLayout() {
  // Coaches load alongside the fonts, so they're ready by the time the first screen opens.
  const coachFiles = useLoadCoachFiles();

  const [loaded, error] = useFonts({
    BricolageGrotesque_700Bold,
    BricolageGrotesque_800ExtraBold,
    Figtree_400Regular,
    Figtree_500Medium,
    Figtree_600SemiBold,
    Figtree_700Bold,
    Figtree_800ExtraBold,
  });

  if (!loaded && !error) {
    return null;
  }

  return (
    <CoachFiles value={coachFiles}>
      {/* Who's signed in; offline never signs anyone out. */}
      <AuthProvider>
        <DbProvider>
          {/* Whether onboarding finished on this phone; renders once it's read. */}
          <OnboardingFinishedProvider>
            {/* Renders once saved settings have loaded, so Food never flashes the wrong mode. */}
            <NutritionSettingsProvider>
              <FoodLogProvider>
                <FoodsProvider>
                  <HideSplash />
                  <StatusBar style="dark" />
                  <Stack screenOptions={{ headerShown: false }}>
                    <Stack.Screen name="(tabs)" />
                    {/* Sign in and Forgot password; consent asked once after a sign-in that needs it. */}
                    <Stack.Screen name="sign-in" />
                    <Stack.Screen name="consent" options={{ presentation: 'modal' }} />
                    {/* Logging food covers the tabs, and closes back to where it was opened. */}
                    <Stack.Screen name="log" options={{ presentation: 'modal' }} />
                    {/* A badge's moment covers everything, tab bar included. */}
                    <Stack.Screen
                      name="badge/[id]"
                      options={{ presentation: 'fullScreenModal', animation: 'fade' }}
                    />
                  </Stack>
                </FoodsProvider>
              </FoodLogProvider>
            </NutritionSettingsProvider>
          </OnboardingFinishedProvider>
        </DbProvider>
      </AuthProvider>
    </CoachFiles>
  );
}
