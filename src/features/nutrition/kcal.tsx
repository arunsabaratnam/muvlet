import { Text, type StyleProp, type TextStyle } from 'react-native';

import { withCommas } from '@/features/onboarding/plan';

import { useShowCalories } from './settings-store';
import { TEXT_GROWTH } from './styles';

/** "390 kcal", or nothing at all in Just meals. Every calorie number in Food goes through here. */
export function Kcal({ value, style }: { value: number; style?: StyleProp<TextStyle> }) {
  if (!useShowCalories()) return null;
  return <Text maxFontSizeMultiplier={TEXT_GROWTH} style={style}>{`${withCommas(Math.round(value))} kcal`}</Text>;
}
