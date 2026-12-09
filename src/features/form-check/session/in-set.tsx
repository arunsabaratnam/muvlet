import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { colors, fonts, MAX_TEXT_GROWTH } from '@/constants/theme';

import { formCheckColors } from '../palette';
import type { SessionState } from '../session';

/** Stands in for the live set, the interruptions and the end until Task 9 builds them: the count and the phase. */
export function InSet({ state }: { state: SessionState }) {
  const hold = state.goal.type === 'hold';
  return (
    <SafeAreaView edges={['top', 'bottom']} style={styles.screen}>
      <Text maxFontSizeMultiplier={1} style={styles.count}>{hold ? Math.round(state.holdMs / 1000) : state.tracking.reps}</Text>
      <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.phase}>{state.phase}</Text>
      <View />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.text, alignItems: 'center', justifyContent: 'center', gap: 8 },
  count: { fontFamily: fonts.headingHeavy, fontSize: 120, lineHeight: 130, color: colors.surface },
  phase: { fontFamily: fonts.bodyBold, fontSize: 17, color: formCheckColors.onDarkSoft },
});
