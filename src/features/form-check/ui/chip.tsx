import { StyleSheet, Text, View } from 'react-native';

import { colors, fonts, MAX_TEXT_GROWTH } from '@/constants/theme';

/** A small label in a pill under a move's name: its kind, its equipment. */
export function Chip({ label, background, color, border }: { label: string; background: string; color: string; border?: boolean }) {
  return (
    <View style={[styles.chip, { backgroundColor: background }, border && styles.chipBorder]}>
      <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={[styles.chipText, { color }]}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  chip: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  chipBorder: { borderWidth: 1, borderColor: colors.border },
  chipText: { fontFamily: fonts.bodyBold, fontSize: 13, lineHeight: 18 },
});
