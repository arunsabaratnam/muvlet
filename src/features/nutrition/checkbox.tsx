import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { colors, fonts } from '@/constants/theme';

import { TEXT_GROWTH } from './styles';

type CheckboxProps = { checked: boolean; label: string; onChange: (checked: boolean) => void };

/** A tick box with its words, read by VoiceOver as a checkbox. */
export function Checkbox({ checked, label, onChange }: CheckboxProps) {
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked }}
      accessibilityLabel={label}
      onPress={() => onChange(!checked)}
      style={styles.checkRow}>
      <View style={[styles.box, checked && styles.boxOn]}>
        {checked ? (
          <Svg width={16} height={16} viewBox="0 0 24 24">
            <Path d="M5 12l5 5 9-10" fill="none" stroke={colors.surface} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" />
          </Svg>
        ) : null}
      </View>
      <Text maxFontSizeMultiplier={TEXT_GROWTH} style={styles.checkText}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  checkRow: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  box: {
    width: 24,
    height: 24,
    borderRadius: 7,
    borderWidth: 2,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  boxOn: {
    borderColor: colors.primary,
    backgroundColor: colors.primary,
  },
  checkText: {
    fontFamily: fonts.bodySemiBold,
    fontSize: 16,
    color: colors.text,
  },
});
