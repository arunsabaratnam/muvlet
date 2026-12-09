import { Pressable, StyleSheet } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { coachColors, colors } from '@/constants/theme';

/** A minus or plus button beside a number; `large` for a sheet's own stepper. */
export function Step({ label, plus, onPress, large }: { label: string; plus: boolean; onPress: () => void; large?: boolean }) {
  const icon = large ? 24 : 20;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={[styles.step, large && styles.large]}>
      <Svg width={icon} height={icon} viewBox="0 0 24 24">
        <Path d={plus ? 'M5 12H19 M12 5V19' : 'M5 12H19'} stroke={colors.primaryPressed} strokeWidth={3.6} strokeLinecap="round" />
      </Svg>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  step: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: coachColors.rex.wash,
    borderWidth: 1,
    borderBottomWidth: 4,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  large: { width: 64, height: 64, borderRadius: 18 },
});
