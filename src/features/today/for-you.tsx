import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import { coachColors, colors, fonts } from '@/constants/theme';
import { forYouHref, readHref } from '@/features/for-you/links';
import { READS, readingMinutes, type ReadId } from '@/features/for-you/reads';

import { CoachStill } from './coach-face';
import { Press } from './press';

/**
 * "Before your workout · 1 min", with the last word, the dot and the minutes held together, so
 * a wrapped label breaks as "Before your / workout · 1 min" and never leaves "min" on its own.
 */
function label(moment: string, minutes: number) {
  const words = moment.split(' ');
  const last = words.pop();
  return [...words, [last, '·', minutes, 'min'].join('\u00a0')].join(' ');
}

/** The first two of today's reads from the coaches. */
export function ForYou({ picks }: { picks: ReadId[] }) {
  const reads = picks.slice(0, 2).map((id) => READS[id]);
  return (
    <View style={styles.section}>
      <View style={styles.header}>
        <Text accessibilityRole="header" style={styles.title}>
          For you
        </Text>
        <Pressable
          accessibilityRole="link"
          accessibilityLabel="See all reads for you"
          onPress={() => router.push(forYouHref(picks))}
          hitSlop={8}
          style={({ pressed }) => [styles.seeAll, pressed && styles.pressed]}>
          <Text style={styles.seeAllText}>See all</Text>
        </Pressable>
      </View>
      <View style={styles.cards}>
        {reads.map((read) => (
          // A new read fades in when the day moves on.
          <Animated.View key={read.id} entering={FadeIn.duration(300)} style={styles.slot}>
            <Press
              accessibilityRole="link"
              accessibilityLabel={read.title}
              onPress={() => router.push(readHref(read.id, 'today'))}
              style={styles.card}>
              <View style={[styles.art, { backgroundColor: coachColors[read.coach].wash }]}>
                <CoachStill coach={read.coach} size={78} zoom={0.9} />
              </View>
              <Text style={styles.kind}>{label(read.moment, readingMinutes(read))}</Text>
              <Text style={styles.cardTitle}>{read.title}</Text>
            </Press>
          </Animated.View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: 10,
  },
  header: {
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
  cards: {
    flexDirection: 'row',
    gap: 10,
  },
  slot: {
    flex: 1,
  },
  card: {
    flex: 1,
    gap: 4,
    paddingTop: 8,
    paddingHorizontal: 8,
    paddingBottom: 12,
    borderRadius: 22,
    borderWidth: 2,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  art: {
    height: 84,
    alignItems: 'center',
    justifyContent: 'flex-end',
    borderRadius: 16,
    overflow: 'hidden',
  },
  kind: {
    marginTop: 4,
    paddingHorizontal: 4,
    fontFamily: fonts.bodyBold,
    fontSize: 13,
    lineHeight: 17,
    color: colors.textMuted,
  },
  cardTitle: {
    paddingHorizontal: 4,
    fontFamily: fonts.heading,
    fontSize: 16,
    lineHeight: 19,
    color: colors.text,
  },
});
