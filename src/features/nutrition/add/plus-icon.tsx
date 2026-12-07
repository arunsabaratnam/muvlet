import Svg, { Path } from 'react-native-svg';

import { colors } from '@/constants/theme';

/** The "+" on add buttons. */
export function PlusIcon({ color = colors.primaryPressed }: { color?: string }) {
  return (
    <Svg width={20} height={20} viewBox="0 0 24 24">
      <Path d="M12 5v14M5 12h14" stroke={color} strokeWidth={2.4} strokeLinecap="round" />
    </Svg>
  );
}
