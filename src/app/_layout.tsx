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
import * as SplashScreen from 'expo-splash-screen';

import { AuthProvider } from '@/features/account/auth-provider';
import { RootStack } from '@/features/account/root-stack';
import { FoodsProvider } from '@/features/nutrition/foods/provider';
import { FoodLogProvider } from '@/features/nutrition/log/store';
import { NutritionSettingsProvider } from '@/features/nutrition/settings-store';
import { OnboardingFinishedProvider } from '@/features/onboarding/finished';
import { WorkoutsProvider } from '@/features/workouts/data/store';
import { CoachFiles, useLoadCoachFiles } from '@/features/welcome/coach';
import { DbProvider } from '@/lib/db/provider';

SplashScreen.preventAutoHideAsync();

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
              {/* The plan, workouts done and the one in progress. */}
              <WorkoutsProvider>
                <FoodLogProvider>
                  <FoodsProvider>
                    {/* Every screen, behind the sign-in gate. */}
                    <RootStack />
                  </FoodsProvider>
                </FoodLogProvider>
              </WorkoutsProvider>
            </NutritionSettingsProvider>
          </OnboardingFinishedProvider>
        </DbProvider>
      </AuthProvider>
    </CoachFiles>
  );
}
