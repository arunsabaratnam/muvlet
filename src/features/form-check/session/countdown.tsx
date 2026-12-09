import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { colors, fonts, MAX_TEXT_GROWTH } from '@/constants/theme';

import type { MoveProfile } from '../moves/types';
import { formCheckColors } from '../palette';

/** 3, 2, 1 on the dark screen: no animation, so reduced motion needs nothing special. */
export function Countdown({ move, count, onCancel }: { move: MoveProfile; count: number; onCancel: () => void }) {
  return (
    <SafeAreaView edges={['top', 'bottom']} style={styles.screen}>
      <View accessibilityRole="timer" accessibilityLabel={`Starting in ${count}`} accessible style={styles.centre}>
        <Text maxFontSizeMultiplier={1} style={styles.number}>{count}</Text>
        <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.title}>Get into position</Text>
        <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.caption}>{move.keyCaptions[0]}</Text>
      </View>
      <View style={styles.footer}>
        <Pressable accessibilityRole="button" accessibilityLabel="Cancel" onPress={onCancel} style={styles.cancel}>
          <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.cancelText}>Cancel</Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.text, justifyContent: 'space-between' },
  centre: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20, gap: 6 },
  number: { fontFamily: fonts.headingHeavy, fontSize: 160, lineHeight: 176, color: colors.surface, fontVariant: ['tabular-nums'] },
  title: { marginTop: 16, textAlign: 'center', fontFamily: fonts.headingHeavy, fontSize: 34, lineHeight: 40, color: colors.surface },
  caption: { textAlign: 'center', fontFamily: fonts.bodySemiBold, fontSize: 17, lineHeight: 22, color: formCheckColors.onDarkSoft },
  footer: { alignItems: 'center', paddingBottom: 12 },
  cancel: { minHeight: 44, minWidth: 44, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center' },
  cancelText: { fontFamily: fonts.bodyExtraBold, fontSize: 17, color: colors.surface, textDecorationLine: 'underline' },
});
