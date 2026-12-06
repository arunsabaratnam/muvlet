import { StyleSheet, Text, View } from 'react-native';

import { colors, fonts } from '@/constants/theme';

import { badgeLabel, badgeSub, isEarned, type Badge } from './badges';
import { PlateBadge } from './plate-badge';

// A cell is a third of a row, so past this the words break mid-word ("workou-ts").
const TEXT_GROWTH = 1.4;

/** A badge's plate, its name, and when it was earned or how close it is. A third of a row. */
export function BadgeCell({ badge, now }: { badge: Badge; now: Date }) {
  const earned = isEarned(badge);
  return (
    <View accessible accessibilityLabel={badgeLabel(badge, now)} style={styles.cell}>
      <PlateBadge mark={badge.mark} unit={badge.unit} metal={badge.metal} earned={earned} />
      <Text maxFontSizeMultiplier={TEXT_GROWTH} style={[styles.name, !earned && styles.nameLocked]}>
        {badge.name}
      </Text>
      <Text maxFontSizeMultiplier={TEXT_GROWTH} style={styles.sub}>
        {badgeSub(badge, now)}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  cell: {
    width: '33.33%',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 2,
  },
  name: {
    fontFamily: fonts.bodyExtraBold,
    fontSize: 13.5,
    lineHeight: 17,
    textAlign: 'center',
    color: colors.text,
  },
  nameLocked: {
    color: colors.textMuted,
  },
  sub: {
    marginTop: -4,
    fontFamily: fonts.bodySemiBold,
    fontSize: 12.5,
    lineHeight: 16,
    textAlign: 'center',
    color: colors.textMuted,
  },
});
