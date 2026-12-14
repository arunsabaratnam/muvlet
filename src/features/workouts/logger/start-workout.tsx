import { router } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/ui/button';
import { Sheet } from '@/components/ui/sheet';
import { colors, fonts, logColors, MAX_TEXT_GROWTH } from '@/constants/theme';

import { useOptionalWorkouts, type WorkoutsStore } from '../data/store';

type From = Parameters<WorkoutsStore['startSession']>[0];

/**
 * Starting a workout from anywhere: it starts and opens the logger, or, with one already going,
 * asks first: Resume it, or Discard it and start. Render `prompt` where the hook is used.
 */
export function useStartWorkout(): { start: (from: From) => Promise<void>; prompt: ReactNode } {
  // Without a workouts store (screens rendered on their own in tests), starting does nothing.
  const store = useOptionalWorkouts();
  const [waiting, setWaiting] = useState<From | null>(null);
  const [failed, setFailed] = useState(false);

  const begin = async (from: From) => {
    if (!store) return;
    try {
      await store.startSession(from);
      router.push('/workout');
    } catch {
      setFailed(true);
    }
  };

  const start = async (from: From) => {
    setFailed(false);
    if (store?.live) setWaiting(from);
    else await begin(from);
  };

  const prompt = (
    <Sheet
      visible={waiting !== null}
      onClose={() => setWaiting(null)}
      header={
        <Text accessibilityRole="header" maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.title}>
          Workout in progress
        </Text>
      }>
      <View style={styles.body}>
        <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.text}>
          {store?.live ? `${store.live.name} is still going. Only one workout can run at a time.` : ''}
        </Text>
        <Button
          title="Resume"
          onPress={() => {
            setWaiting(null);
            router.push('/workout');
          }}
        />
        <Pressable
          accessibilityRole="button"
          onPress={async () => {
            const from = waiting;
            setWaiting(null);
            if (!from || !store) return;
            await store.discardSession().catch(() => {});
            await begin(from);
          }}
          style={styles.discard}>
          <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.discardText}>
            Discard and start
          </Text>
        </Pressable>
      </View>
    </Sheet>
  );

  return {
    start,
    prompt: (
      <>
        {prompt}
        {failed ? (
          <Text accessibilityRole="alert" maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.error}>
            The workout didn&apos;t start. Try again.
          </Text>
        ) : null}
      </>
    ),
  };
}

const styles = StyleSheet.create({
  title: {
    fontFamily: fonts.heading,
    fontSize: 22,
    color: colors.text,
  },
  body: {
    gap: 10,
  },
  text: {
    fontFamily: fonts.body,
    fontSize: 16,
    color: colors.textSoft,
  },
  discard: {
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  discardText: {
    fontFamily: fonts.bodyBold,
    fontSize: 16,
    color: logColors.failure,
  },
  error: {
    fontFamily: fonts.bodyBold,
    fontSize: 15,
    color: logColors.failure,
  },
});
