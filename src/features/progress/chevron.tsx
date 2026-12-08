import Svg, { Path } from 'react-native-svg';

import { colors } from '@/constants/theme';

/** The ">" on a card that opens another page. */
export function Chevron() {
  return (
    <Svg width={22} height={22} viewBox="0 0 24 24">
      <Path
        d="M9 6l6 6-6 6"
        fill="none"
        stroke={colors.textMuted}
        strokeWidth={2.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}
