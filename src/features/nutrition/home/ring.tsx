import Svg, { Circle, G, Path } from 'react-native-svg';

import { colors } from '@/constants/theme';

const R = 32;
const LENGTH = 2 * Math.PI * R;

type RingProps = {
  /** How much of the target is eaten: 0 to 1, or more when over. */
  share: number;
  color: string;
  label: string;
};

/**
 * A ring that fills as the day goes. Past the target it stays full and a short amber arc
 * shows the extra, never red.
 */
export function Ring({ share, color, label }: RingProps) {
  const filled = Math.min(Math.max(share, 0), 1) * LENGTH;
  const extra = share > 1 ? Math.min(share - 1, 1) * LENGTH : 0;
  return (
    <Svg width={78} height={78} viewBox="0 0 80 80" accessibilityLabel={label}>
      <Circle cx={40} cy={40} r={R} fill="none" stroke={colors.surfaceMuted} strokeWidth={9} />
      {filled > 0 ? (
        <Circle
          cx={40}
          cy={40}
          r={R}
          fill="none"
          stroke={color}
          strokeWidth={9}
          strokeLinecap="round"
          strokeDasharray={`${filled} ${LENGTH}`}
          transform="rotate(-90 40 40)"
        />
      ) : null}
      {extra > 0 ? (
        <Circle
          cx={40}
          cy={40}
          r={R}
          fill="none"
          stroke={colors.warning}
          strokeWidth={9}
          strokeLinecap="round"
          strokeDasharray={`${extra} ${LENGTH}`}
          transform="rotate(-90 40 40)"
        />
      ) : null}
      <G transform="translate(29 29)">
        <Path
          d="M7 3v8M5 3v5a2 2 0 0 0 4 0V3M7 11v10M17 3c-2 0-3 2-3 5v5h3v8"
          fill="none"
          stroke={colors.textMuted}
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </G>
    </Svg>
  );
}
