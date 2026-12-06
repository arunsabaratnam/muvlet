import { StyleSheet, Text, View } from 'react-native';

import { Press } from '@/features/today/press';

import { card, page } from './card-style';
import { Chevron } from './chevron';
import { NO_PRS, PRRow } from './pr-row';
import type { PR } from './workouts';

type PRsCardProps = {
  /** Newest first. The card shows the first three. */
  prs: PR[];
  onOpen: () => void;
};

/** Your newest bests on Progress. Tapping it opens every workout and PR. */
export function PRsCard({ prs, onOpen }: PRsCardProps) {
  return (
    <Press
      accessibilityRole="button"
      accessibilityLabel="PRs. Open all your workouts and PRs"
      onPress={onOpen}
      style={[card.panel, styles.panel]}>
      <View style={styles.head}>
        <Text style={card.heading}>PRs</Text>
        <Chevron />
      </View>
      {prs.length ? (
        prs
          .slice(0, 3)
          .map((pr, index) => (
            <PRRow key={`${pr.exercise}-${pr.day}`} pr={pr} first={index === 0} />
          ))
      ) : (
        <Text style={[page.empty, styles.empty]}>{NO_PRS}</Text>
      )}
    </Press>
  );
}

const styles = StyleSheet.create({
  panel: {
    gap: 0,
    paddingBottom: 6,
  },
  head: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  empty: {
    paddingTop: 8,
    paddingBottom: 10,
  },
});
