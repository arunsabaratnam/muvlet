import { router, useLocalSearchParams } from 'expo-router';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import { coachColors, colors, fonts } from '@/constants/theme';
import { BackLink } from '@/features/progress/back-link';
import { page } from '@/features/progress/card-style';
import { CoachFace } from '@/features/today/coach-face';
import { Press } from '@/features/today/press';
import type { CoachName } from '@/features/welcome/coach';

import { readHref } from './links';
import { MissingRead } from './missing-read';
import { COACH_AREAS, COACH_NAMES, COACH_ORDER, READS, readingMinutes } from './reads';
import { useForYou } from './store';

const isCoach = (value: unknown): value is CoachName =>
  typeof value === 'string' && (COACH_ORDER as string[]).includes(value);

/** One coach's reads in order. Read ones have a tick, today's is marked, and nothing is locked. */
export default function CoachScreen() {
  const { coach } = useLocalSearchParams<{ coach?: string }>();
  if (!isCoach(coach)) return <MissingRead text="That coach isn't here." />;
  return <Coach coach={coach} />;
}

function Coach({ coach }: { coach: CoachName }) {
  const { series, progress, isRead, today } = useForYou();
  const reads = series(coach);
  const { done, total } = progress(coach);
  const tint = coachColors[coach];

  return (
    <SafeAreaView edges={['top']} style={page.screen}>
      <ScrollView contentContainerStyle={styles.content}>
        <BackLink label="For you" fallback="/today/for-you" />

        <View style={styles.head}>
          <CoachFace coach={coach} size={72} zoom={1.1} />
          <View style={styles.headText}>
            <Text accessibilityRole="header" style={styles.name}>
              {COACH_NAMES[coach]}
            </Text>
            <Text style={styles.sub}>
              {COACH_AREAS[coach]} · {done} of {total} read
            </Text>
          </View>
        </View>

        <View style={styles.list}>
          {reads.map((id, index) => {
            const read = READS[id];
            const wasRead = isRead(id);
            const isToday = !wasRead && today.kind === 'read' && today.id === id;
            return (
              <Press
                key={id}
                accessibilityRole="link"
                accessibilityLabel={`${read.title}${wasRead ? ', read' : isToday ? ', today' : ''}`}
                onPress={() => router.push(readHref(id, 'coach'))}
                style={[styles.row, index > 0 && styles.rule]}>
                {wasRead ? (
                  <View style={styles.tick}>
                    <Svg width={16} height={16} viewBox="0 0 24 24">
                      <Path
                        d="M5 12.5l4.5 4.5L19 7.5"
                        fill="none"
                        stroke={colors.onPrimary}
                        strokeWidth={3}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </Svg>
                  </View>
                ) : (
                  <View
                    style={[
                      styles.number,
                      isToday && { borderWidth: 3, borderColor: tint.ink },
                    ]}>
                    <Text style={[styles.numberText, isToday && { color: tint.text }]}>
                      {index + 1}
                    </Text>
                  </View>
                )}
                <View style={styles.grow}>
                  <Text style={[styles.title, isToday && styles.titleToday, wasRead && styles.titleRead]}>
                    {read.title}
                  </Text>
                  <Text style={styles.minutes}>{readingMinutes(read)} min</Text>
                </View>
                {isToday ? (
                  <Text style={[styles.todayPill, { backgroundColor: tint.wash, color: tint.text }]}>
                    Today
                  </Text>
                ) : null}
              </Press>
            );
          })}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  content: {
    gap: 20,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 32,
  },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: 4,
  },
  headText: {
    gap: 2,
  },
  name: {
    fontFamily: fonts.headingHeavy,
    fontSize: 30,
    lineHeight: 34,
    letterSpacing: -0.4,
    color: colors.text,
  },
  sub: {
    fontFamily: fonts.bodyBold,
    fontSize: 15,
    color: colors.textSoft,
  },
  list: {
    overflow: 'hidden',
    borderRadius: 22,
    borderWidth: 2,
    borderBottomWidth: 6,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  row: {
    minHeight: 64,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 12,
    paddingHorizontal: 16,
  },
  rule: {
    borderTopWidth: 2,
    borderTopColor: colors.surfaceMuted,
  },
  tick: {
    width: 30,
    height: 30,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 15,
    backgroundColor: colors.success,
  },
  number: {
    width: 30,
    height: 30,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 15,
    borderWidth: 2,
    borderColor: colors.disabledEdge,
  },
  numberText: {
    fontFamily: fonts.bodyExtraBold,
    fontSize: 14,
    color: colors.textMuted,
  },
  grow: {
    flex: 1,
    gap: 2,
  },
  title: {
    fontFamily: fonts.bodyBold,
    fontSize: 16,
    lineHeight: 21,
    color: colors.text,
  },
  titleToday: {
    fontFamily: fonts.bodyExtraBold,
  },
  titleRead: {
    color: colors.textMuted,
  },
  minutes: {
    fontFamily: fonts.bodySemiBold,
    fontSize: 13,
    color: colors.textMuted,
  },
  todayPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    overflow: 'hidden',
    fontFamily: fonts.bodyExtraBold,
    fontSize: 12,
  },
});
