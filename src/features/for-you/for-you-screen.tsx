import { router, useLocalSearchParams } from 'expo-router';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import { coachColors, colors, fonts } from '@/constants/theme';
import { BackLink } from '@/features/progress/back-link';
import { page } from '@/features/progress/card-style';
import { CoachStill } from '@/features/today/coach-face';
import { Press } from '@/features/today/press';

import { allReadsHref, parsePicks, readHref } from './links';
import { ReadRow } from './read-row';
import { READS, readingMinutes } from './reads';

/** One read for right now, two up next, and a way to every read. Opened from Today. */
export default function ForYouScreen() {
  const { picks } = useLocalSearchParams<{ picks?: string }>();
  const [now, ...rest] = parsePicks(typeof picks === 'string' ? picks : undefined).map(
    (id) => READS[id],
  );
  const upNext = rest.slice(0, 2);

  return (
    <SafeAreaView edges={['top']} style={page.screen}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.top}>
          <BackLink label="Today" fallback="/today" />
          <Text accessibilityRole="header" style={page.title}>
            For you
          </Text>
        </View>

        <Press
          accessibilityRole="link"
          accessibilityLabel={now.title}
          onPress={() => router.push(readHref(now.id, 'for-you'))}
          style={styles.hero}>
          <View style={[styles.art, { backgroundColor: coachColors[now.coach].wash }]}>
            <CoachStill coach={now.coach} size={112} zoom={0.85} />
          </View>
          <Text style={styles.when}>
            {now.moment} · {readingMinutes(now)} min
          </Text>
          <Text style={styles.heroTitle}>{now.title}</Text>
        </Press>

        <View style={styles.upNext}>
          <Text accessibilityRole="header" style={styles.heading}>
            Up next
          </Text>
          {upNext.map((read) => (
            <ReadRow
              key={read.id}
              read={read}
              sub={
                read.moment === now.moment
                  ? `${readingMinutes(read)} min`
                  : `${read.moment} · ${readingMinutes(read)} min`
              }
              onPress={() => router.push(readHref(read.id, 'for-you'))}
            />
          ))}
        </View>

        <View style={styles.spacer} />

        <Press
          accessibilityRole="link"
          onPress={() => router.push(allReadsHref)}
          style={styles.all}>
          <Text style={styles.allText}>All reads</Text>
          <Svg width={18} height={18} viewBox="0 0 24 24">
            <Path
              d="M9 6l6 6-6 6"
              fill="none"
              stroke={colors.text}
              strokeWidth={2.5}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </Svg>
        </Press>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  // Grows to the screen, so All reads sits at the bottom, and scrolls if text is large.
  content: {
    flexGrow: 1,
    gap: 20,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 24,
  },
  top: {
    gap: 4,
  },
  hero: {
    gap: 8,
    paddingTop: 8,
    paddingHorizontal: 8,
    paddingBottom: 20,
    borderRadius: 24,
    borderWidth: 2,
    borderBottomWidth: 6,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  art: {
    height: 120,
    alignItems: 'center',
    justifyContent: 'flex-end',
    borderRadius: 18,
    overflow: 'hidden',
  },
  when: {
    marginTop: 8,
    paddingHorizontal: 10,
    fontFamily: fonts.bodyBold,
    fontSize: 14,
    color: colors.textMuted,
  },
  heroTitle: {
    paddingHorizontal: 10,
    fontFamily: fonts.headingHeavy,
    fontSize: 26,
    lineHeight: 30,
    letterSpacing: -0.3,
    color: colors.text,
  },
  upNext: {
    gap: 4,
  },
  heading: {
    marginHorizontal: 4,
    marginBottom: 6,
    fontFamily: fonts.heading,
    fontSize: 19,
    color: colors.text,
  },
  spacer: {
    flex: 1,
  },
  all: {
    alignSelf: 'center',
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 20,
    borderRadius: 999,
    borderWidth: 2,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  allText: {
    fontFamily: fonts.bodyExtraBold,
    fontSize: 15,
    color: colors.text,
  },
});
