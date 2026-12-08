import { router } from 'expo-router';
import { useMemo } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { BackLink } from './back-link';
import { BadgeCell } from './badge-cell';
import { BADGE_GROUPS, BADGES, isEarned } from './badges';
import { card, page } from './card-style';

/** All 18 badges, in their three groups. Opened from the badges card on Progress. */
export default function BadgesScreen() {
  const now = useMemo(() => new Date(), []);
  const count = `${BADGES.filter(isEarned).length} of ${BADGES.length}`;

  return (
    <SafeAreaView edges={['top']} style={page.screen}>
      <ScrollView contentContainerStyle={[page.content, styles.content]}>
        <BackLink label="Progress" />
        <View style={styles.titleRow}>
          <Text accessibilityRole="header" style={page.title}>
            Badges
          </Text>
          <Text style={card.muted}>{count}</Text>
        </View>
        {BADGE_GROUPS.map((group) => (
          <View key={group} style={[card.panel, styles.group]}>
            <Text accessibilityRole="header" style={card.heading}>
              {group}
            </Text>
            <View style={styles.grid}>
              {BADGES.filter((badge) => badge.group === group).map((badge) => (
                <BadgeCell
                  key={badge.id}
                  badge={badge}
                  now={now}
                  onOpen={({ id }) => router.push({ pathname: '/badge/[id]', params: { id } })}
                />
              ))}
            </View>
          </View>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  content: {
    gap: 16,
    paddingTop: 4,
  },
  titleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    marginTop: -8,
    paddingRight: 4,
  },
  group: {
    gap: 16,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    rowGap: 16,
  },
});
