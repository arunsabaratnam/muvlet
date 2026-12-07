import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors, fonts } from '@/constants/theme';
import { forYouHref, readHref } from '@/features/for-you/links';
import { useForYou } from '@/features/for-you/store';
import { TodayCardView } from '@/features/for-you/today-card';

/** Today's one read from the coaches. A first day has just the read, with nothing to browse. */
export function ForYou() {
  const { day } = useForYou();
  return (
    <View style={styles.section}>
      <View style={styles.header}>
        <Text accessibilityRole="header" style={styles.title}>
          For you
        </Text>
        {day.first ? null : (
          <Pressable
            accessibilityRole="link"
            accessibilityLabel="See all reads for you"
            onPress={() => router.push(forYouHref())}
            hitSlop={8}
            style={({ pressed }) => [styles.seeAll, pressed && styles.pressed]}>
            <Text style={styles.seeAllText}>See all</Text>
          </Pressable>
        )}
      </View>
      <TodayCardView size="small" onOpen={(id) => router.push(readHref(id, 'today'))} />
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: 10,
  },
  header: {
    minHeight: 44,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 2,
  },
  title: {
    fontFamily: fonts.heading,
    fontSize: 19,
    color: colors.text,
  },
  seeAll: {
    minHeight: 44,
    justifyContent: 'center',
    paddingLeft: 8,
  },
  pressed: {
    opacity: 0.6,
  },
  seeAllText: {
    fontFamily: fonts.bodyExtraBold,
    fontSize: 15,
    color: colors.primaryPressed,
  },
});
