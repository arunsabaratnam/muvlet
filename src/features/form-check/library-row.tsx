import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { coachColors, colors, fonts, MAX_TEXT_GROWTH } from '@/constants/theme';

import { Figure } from './figure';
import type { MoveProfile, Support } from './moves/types';

const BADGES: Record<Support, { label: 'Coaching' | 'Counts only' | 'Guide' }> = {
  coaching: { label: 'Coaching' },
  counts: { label: 'Counts only' },
  guide: { label: 'Guide' },
};

/** Says how much the camera does for a move. */
export function SupportBadge({ label }: { label: 'Coaching' | 'Counts only' | 'Guide' }) {
  const tint =
    label === 'Coaching'
      ? { backgroundColor: coachColors.rex.wash, color: coachColors.rex.text }
      : label === 'Counts only'
        ? { backgroundColor: colors.surfaceMuted, color: colors.text }
        : { backgroundColor: 'transparent', color: colors.textSoft, borderWidth: 1, borderColor: colors.border };
  return (
    <View style={[styles.badge, { backgroundColor: tint.backgroundColor }, 'borderWidth' in tint && tint]}>
      <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={[styles.badgeText, { color: tint.color }]}>
        {label}
      </Text>
    </View>
  );
}

type LibraryRowProps = {
  move: MoveProfile;
  detail: string;
  /** The kind's wash, behind the figure. */
  wash: string;
  last: boolean;
  onPress: () => void;
  onInfo: () => void;
};

/** One move: its figure, name, detail and badge, with an (i) that shows how to do it. */
export function LibraryRow({ move, detail, wash, last, onPress, onInfo }: LibraryRowProps) {
  const name = move.name.toLowerCase();
  return (
    <View style={[styles.row, !last && styles.divider]}>
      <Pressable accessibilityRole="button" onPress={onPress} style={styles.main}>
        <View style={[styles.thumb, { backgroundColor: wash }]}>
          <Figure pose={move.keyPoses[0]} size={44} color={colors.primaryPressed} />
        </View>
        <View style={styles.text}>
          <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.name}>
            {move.name}
          </Text>
          <View style={styles.meta}>
            <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.detail}>
              {detail}
            </Text>
            <SupportBadge label={BADGES[move.support].label} />
          </View>
        </View>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`How to do a ${name}`}
        onPress={onInfo}
        style={styles.info}>
        <Svg width={22} height={22} viewBox="0 0 24 24">
          <Circle cx={12} cy={12} r={9} fill="none" stroke={colors.textSoft} strokeWidth={2} />
          <Path d="M12 11v6" stroke={colors.textSoft} strokeWidth={2.4} strokeLinecap="round" />
          <Circle cx={12} cy={7.6} r={1.4} fill={colors.textSoft} />
        </Svg>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { minHeight: 76, flexDirection: 'row', alignItems: 'center' },
  divider: { borderBottomWidth: 1, borderBottomColor: colors.surfaceMuted },
  main: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  thumb: { width: 52, height: 52, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  text: { flex: 1, minWidth: 0, gap: 5 },
  name: { fontFamily: fonts.bodyExtraBold, fontSize: 15, lineHeight: 19, color: colors.text },
  meta: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  detail: { fontFamily: fonts.bodySemiBold, fontSize: 13, lineHeight: 16, color: colors.textSoft },
  badge: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999 },
  badgeText: { fontFamily: fonts.bodyBold, fontSize: 13 },
  info: { width: 44, height: 44, marginRight: -6, alignItems: 'center', justifyContent: 'center' },
});
