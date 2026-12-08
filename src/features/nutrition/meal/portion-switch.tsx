import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors, fonts } from '@/constants/theme';
import { TEXT_GROWTH } from '../styles';

const PORTIONS = [
  { value: 1, label: 'All', spoken: 'All' },
  { value: 0.75, label: '¾', spoken: 'Three quarters' },
  { value: 0.5, label: '½', spoken: 'Half' },
  { value: 0.25, label: '¼', spoken: 'A quarter' },
] as const;

/** "How much did you eat?": All, ¾, ½ or ¼ of the meal, which scales every item at once. */
export function PortionSwitch({ value, onChange }: { value: number; onChange: (value: number) => void }) {
  return (
    <View style={styles.section}>
      <Text maxFontSizeMultiplier={TEXT_GROWTH} style={styles.label}>How much did you eat?</Text>
      <View accessibilityRole="radiogroup" style={styles.track}>
        {PORTIONS.map((portion) => {
          const on = portion.value === value;
          return (
            <Pressable
              key={portion.value}
              accessibilityRole="radio"
              accessibilityLabel={portion.spoken}
              accessibilityState={{ checked: on }}
              onPress={() => onChange(portion.value)}
              style={[styles.option, on && styles.optionOn]}>
              <Text maxFontSizeMultiplier={TEXT_GROWTH} style={[styles.text, on && styles.textOn]}>{portion.label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: 10,
  },
  label: {
    fontFamily: fonts.bodyBold,
    fontSize: 14,
    color: colors.textMuted,
  },
  track: {
    flexDirection: 'row',
    padding: 4,
    borderRadius: 16,
    backgroundColor: colors.surfaceMuted,
  },
  option: {
    flex: 1,
    minHeight: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  optionOn: {
    backgroundColor: colors.surface,
  },
  text: {
    fontFamily: fonts.bodyBold,
    fontSize: 17,
    color: colors.text,
  },
  textOn: {
    fontFamily: fonts.bodyExtraBold,
  },
});
