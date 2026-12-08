import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors, fonts } from '@/constants/theme';

import { TEXT_GROWTH } from '../styles';

type ValueRowProps = {
  label: string;
  value: string;
  /** "Protein, 140 grams": the value as VoiceOver should say it. */
  accessibilityLabel: string;
  onPress: () => void;
  last?: boolean;
};

/** A row in a card: what it is, and a button showing its value that opens a way to change it. */
export function ValueRow({ label, value, accessibilityLabel, onPress, last }: ValueRowProps) {
  return (
    <View style={[styles.row, !last && styles.divider]}>
      <Text maxFontSizeMultiplier={TEXT_GROWTH} style={styles.label}>
        {label}
      </Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        onPress={onPress}
        style={({ pressed }) => [styles.value, pressed && styles.pressed]}>
        <Text maxFontSizeMultiplier={TEXT_GROWTH} style={styles.valueText}>
          {value}
        </Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingLeft: 18,
    paddingRight: 10,
    paddingVertical: 6,
  },
  divider: {
    borderBottomWidth: 1,
    borderBottomColor: colors.surfaceMuted,
  },
  label: {
    flexShrink: 1,
    fontFamily: fonts.bodySemiBold,
    fontSize: 16,
    color: colors.text,
  },
  value: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 12,
    borderRadius: 12,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
  },
  pressed: {
    backgroundColor: colors.surfaceMuted,
  },
  valueText: {
    fontFamily: fonts.bodyBold,
    fontSize: 15,
    color: colors.text,
  },
});
