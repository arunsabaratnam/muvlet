import { Pressable, StyleSheet, Text } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { colors, fonts } from '@/constants/theme';

import { TEXT_GROWTH } from '../styles';

/** A choice that's on or off, like Vegan or Nuts, with a tick when it's on. */
export function Chip({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={[styles.chip, selected && styles.on]}>
      {selected ? (
        <Svg width={16} height={16} viewBox="0 0 24 24">
          <Path
            d="M5 12l5 5 9-10"
            fill="none"
            stroke={colors.onPrimary}
            strokeWidth={3}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </Svg>
      ) : null}
      <Text maxFontSizeMultiplier={TEXT_GROWTH} style={[styles.text, selected && styles.onText]}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 16,
    borderRadius: 999,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  on: {
    paddingLeft: 12,
    paddingRight: 14,
    backgroundColor: colors.primaryPressed,
    borderColor: colors.primaryPressed,
  },
  text: {
    fontFamily: fonts.bodyBold,
    fontSize: 15,
    color: colors.text,
  },
  onText: {
    color: colors.onPrimary,
  },
});
