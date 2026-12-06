import { StyleSheet, Text, View } from 'react-native';

import { Press } from '@/features/today/press';

import { BadgeCell } from './badge-cell';
import { cardBadges, isEarned, type Badge } from './badges';
import { card } from './card-style';
import { Chevron } from './chevron';

type BadgesCardProps = {
  badges: Badge[];
  now: Date;
  onOpen: () => void;
};

/** One row on Progress: your two newest badges and the next to earn. Tapping it opens all. */
export function BadgesCard({ badges, now, onOpen }: BadgesCardProps) {
  const count = `${badges.filter(isEarned).length} of ${badges.length}`;
  return (
    <Press
      accessibilityRole="button"
      accessibilityLabel={`Badges, ${count}. Open all badges`}
      onPress={onOpen}
      style={[card.panel, styles.panel]}>
      <View style={styles.head}>
        <Text style={[card.heading, styles.title]}>Badges</Text>
        <Text style={card.muted}>{count}</Text>
        <Chevron />
      </View>
      <View style={styles.row}>
        {cardBadges(badges).map((badge) => (
          <BadgeCell key={badge.id} badge={badge} now={now} />
        ))}
      </View>
    </Press>
  );
}

const styles = StyleSheet.create({
  panel: {
    gap: 16,
  },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  title: {
    flex: 1,
  },
  row: {
    flexDirection: 'row',
  },
});
