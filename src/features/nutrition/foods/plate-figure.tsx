import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { colors, fonts } from '@/constants/theme';

import { plateColors, TEXT_GROWTH } from '../styles';

type PlateFigureProps = {
  /** "1 cup · about the size of your fist". */
  caption: string;
  /** How much food is on the plate against the usual amount (1 = usual). */
  scale: number;
};

/** A plate with the chosen amount of food on it, and the amount in words. */
export function PlateFigure({ caption, scale }: PlateFigureProps) {
  // The food's area follows the amount, up to the plate's edge.
  const food = Math.min(30 * Math.sqrt(scale), 38);
  return (
    <View style={styles.figure}>
      <Svg width={190} height={190} viewBox="0 0 100 100" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Circle cx={50} cy={52} r={44} fill="#000000" opacity={0.06} />
        <Circle cx={50} cy={50} r={44} fill={plateColors.plate} stroke={plateColors.rim} strokeWidth={1.5} />
        <Circle cx={50} cy={50} r={food} fill={plateColors.food} />
      </Svg>
      <View style={styles.caption}>
        <Text maxFontSizeMultiplier={TEXT_GROWTH} style={styles.captionText}>
          {caption}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  figure: {
    height: 230,
    borderRadius: 22,
    backgroundColor: plateColors.backdrop,
    alignItems: 'center',
    justifyContent: 'center',
  },
  caption: {
    position: 'absolute',
    left: 14,
    right: 14,
    bottom: 14,
    alignItems: 'flex-start',
  },
  captionText: {
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 999,
    overflow: 'hidden',
    backgroundColor: colors.surface,
    fontFamily: fonts.bodySemiBold,
    fontSize: 14,
    color: colors.text,
  },
});
