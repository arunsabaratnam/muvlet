import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { colors, fonts } from '@/constants/theme';

import { dayLabel } from '../log/dates';
import { TEXT_GROWTH } from '../styles';

type DaySwitcherProps = {
  day: string;
  today: string;
  onPrevious: () => void;
  onNext: () => void;
};

function Chevron({ direction, color }: { direction: 'left' | 'right'; color: string }) {
  return (
    <Svg width={18} height={18} viewBox="0 0 24 24">
      <Path
        d={direction === 'left' ? 'M15 6l-6 6 6 6' : 'M9 6l6 6-6 6'}
        fill="none"
        stroke={color}
        strokeWidth={2.4}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

/** "‹ Today, Dec 7 ›": steps through past days. There's nothing to log ahead of today. */
export function DaySwitcher({ day, today, onPrevious, onNext }: DaySwitcherProps) {
  const isToday = day === today;
  return (
    <View style={styles.row}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Previous day"
        onPress={onPrevious}
        style={styles.arrow}>
        <Chevron direction="left" color={colors.textSoft} />
      </Pressable>
      <Text maxFontSizeMultiplier={TEXT_GROWTH} style={styles.label}>{dayLabel(day, today)}</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Next day"
        accessibilityState={{ disabled: isToday }}
        disabled={isToday}
        onPress={onNext}
        style={styles.arrow}>
        <Chevron direction="right" color={isToday ? colors.disabledEdge : colors.textSoft} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    marginLeft: -14,
    marginVertical: -6,
  },
  arrow: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    fontFamily: fonts.bodySemiBold,
    fontSize: 15,
    color: colors.textSoft,
  },
});
