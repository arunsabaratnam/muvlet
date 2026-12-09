import { useEffect, useState } from 'react';
import { AppState, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/ui';
import { colors, fonts, MAX_TEXT_GROWTH } from '@/constants/theme';

import type { SessionState } from '../session';
import { countOf, isEmpty, keptOf, SetCard } from './parts';

/** How often the minutes since the pause are worked out again while this is open. */
const REFRESH_MS = 15_000;

function pausedAgo(now: number, pausedAt = now) {
  const minutes = Math.round((now - pausedAt) / 60_000);
  if (minutes < 1) return 'The set paused a moment ago.';
  return minutes === 1 ? 'The set paused 1 minute ago.' : `The set paused ${minutes} minutes ago.`;
}

/**
 * A call, the lock button or another app paused the set: carry on, keep what's done (or leave,
 * with nothing to keep), or redo it.
 */
export function Resume({ state, onCarryOn, onEnd, onLeave, onRedo }: {
  state: SessionState;
  onCarryOn: () => void;
  onEnd: () => void;
  onLeave: () => void;
  onRedo: () => void;
}) {
  // This opens while the app is away, so it reads the clock again on coming back.
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const refresh = () => setNow(Date.now());
    const subscription = AppState.addEventListener('change', next => {
      if (next === 'active') refresh();
    });
    const timer = setInterval(refresh, REFRESH_MS);
    return () => {
      subscription.remove();
      clearInterval(timer);
    };
  }, []);
  return (
    <SafeAreaView edges={['top', 'bottom']} style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.head}>
          <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} accessibilityRole="header" style={styles.title}>Pick up where you left off?</Text>
          <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.sub}>{pausedAgo(now, state.pausedAt)}</Text>
        </View>
        <SetCard state={state} axel />
        <View style={styles.buttons}>
          <Button title={`Carry on from ${countOf(state).done}`} onPress={onCarryOn} />
          {isEmpty(state) ? (
            <Button title="Leave without saving" variant="secondary" onPress={onLeave} />
          ) : (
            <Button title={`Keep ${keptOf(state)} and end the set`} variant="secondary" onPress={onEnd} />
          )}
          <Button title="Redo the set" variant="secondary" onPress={onRedo} />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { gap: 16, paddingHorizontal: 16, paddingTop: 48, paddingBottom: 16 },
  head: { gap: 6 },
  title: { fontFamily: fonts.headingHeavy, fontSize: 30, lineHeight: 36, letterSpacing: -0.4, color: colors.text },
  sub: { fontFamily: fonts.body, fontSize: 15, lineHeight: 21, color: colors.textSoft },
  buttons: { gap: 10 },
});
