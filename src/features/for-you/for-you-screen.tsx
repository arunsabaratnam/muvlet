import { router } from 'expo-router';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import { coachColors, colors, fonts } from '@/constants/theme';
import { BackLink } from '@/features/progress/back-link';
import { page } from '@/features/progress/card-style';
import { CoachFace } from '@/features/today/coach-face';
import { Press } from '@/features/today/press';
import type { CoachName } from '@/features/welcome/coach';

import { coachHref, readHref, savedHref } from './links';
import { COACH_AREAS, COACH_NAMES, COACH_ORDER, READS } from './reads';
import { useForYou } from './store';
import { TodayCardView } from './today-card';

/** Today's read on top, then how far through each coach's series you are. Opened from Today. */
export default function ForYouScreen() {
  const { saved } = useForYou();

  return (
    <SafeAreaView edges={['top']} style={page.screen}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.top}>
          <BackLink label="Today" fallback="/today" />
          <Text accessibilityRole="header" style={page.title}>
            For you
          </Text>
        </View>

        <TodayCardView size="large" onOpen={(id) => router.push(readHref(id, 'for-you'))} />

        <View style={styles.coaches}>
          <Text accessibilityRole="header" style={styles.heading}>
            Your coaches
          </Text>
          {COACH_ORDER.map((coach) => (
            <CoachRow key={coach} coach={coach} />
          ))}
          {saved.length ? (
            <Press
              accessibilityRole="link"
              accessibilityLabel={`Saved, ${saved.length}`}
              onPress={() => router.push(savedHref)}
              style={[styles.row, styles.savedRow]}>
              <View style={styles.bookmark}>
                <Svg width={20} height={20} viewBox="0 0 24 24">
                  <Path
                    d="M7 4h10v16l-5-3.5L7 20z"
                    fill={colors.text}
                    stroke={colors.text}
                    strokeWidth={2}
                    strokeLinejoin="round"
                  />
                </Svg>
              </View>
              <Text style={[styles.name, styles.grow]}>Saved</Text>
              <Text style={styles.count}>{saved.length}</Text>
            </Press>
          ) : null}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

/** A coach: what's next from them, and how far through their series you are. */
function CoachRow({ coach }: { coach: CoachName }) {
  const { progress, today } = useForYou();
  const { total, done, next, fresh } = progress(coach);
  if (!total) return null;

  const name = COACH_NAMES[coach];
  const area = COACH_AREAS[coach];
  const finished = done === total;
  // Today's read is theirs, wherever it sits in the series (Ask can pick a later one).
  const isToday = today.kind === 'read' && !today.done && READS[today.id].coach === coach;
  // Today's read is named in the card above, so its row just says so.
  const line = finished
    ? `All ${total} read`
    : isToday
      ? "Today's read"
      : fresh
        ? `New: ${READS[fresh].title}`
        : `Next: ${READS[next!].title}`;
  const label = `${name}, ${area}, ${finished ? `all ${total} read` : `${done} of ${total} read`}${
    fresh ? ', new read' : ''
  }`;

  return (
    <Press
      accessibilityRole="link"
      accessibilityLabel={label}
      onPress={() => router.push(coachHref(coach))}
      style={styles.row}>
      <CoachFace coach={coach} size={48} zoom={1.1} />
      <View style={styles.grow}>
        <View style={styles.nameLine}>
          <Text style={styles.name}>
            {name} <Text style={styles.area}>· {area}</Text>
          </Text>
          {fresh ? (
            <Text
              style={[
                styles.newPill,
                { backgroundColor: coachColors[coach].wash, color: coachColors[coach].text },
              ]}>
              New
            </Text>
          ) : null}
        </View>
        <Text numberOfLines={1} style={styles.line}>
          {line}
        </Text>
      </View>
      {finished ? (
        <View style={styles.tick}>
          <Svg width={15} height={15} viewBox="0 0 24 24">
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
        <View style={styles.progress}>
          <Text style={styles.count}>
            {done} of {total}
          </Text>
          {/* No bar until there's progress, so a new series doesn't look like homework. */}
          {done ? (
            <View testID="progress-bar" style={styles.track}>
              <View
                style={[
                  styles.fill,
                  { width: `${(done / total) * 100}%`, backgroundColor: coachColors[coach].ink },
                ]}
              />
            </View>
          ) : null}
        </View>
      )}
    </Press>
  );
}

const styles = StyleSheet.create({
  content: {
    gap: 20,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 32,
  },
  top: {
    gap: 4,
  },
  coaches: {
    gap: 2,
  },
  heading: {
    marginHorizontal: 4,
    marginBottom: 6,
    fontFamily: fonts.heading,
    fontSize: 19,
    color: colors.text,
  },
  row: {
    minHeight: 64,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 8,
    paddingHorizontal: 4,
  },
  grow: {
    flex: 1,
    gap: 2,
  },
  nameLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  name: {
    fontFamily: fonts.bodyExtraBold,
    fontSize: 16,
    color: colors.text,
  },
  area: {
    fontFamily: fonts.bodySemiBold,
    color: colors.textSoft,
  },
  newPill: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
    overflow: 'hidden',
    fontFamily: fonts.bodyExtraBold,
    fontSize: 11.5,
  },
  line: {
    fontFamily: fonts.bodySemiBold,
    fontSize: 13.5,
    color: colors.textSoft,
  },
  progress: {
    width: 56,
    alignItems: 'flex-end',
    gap: 5,
  },
  count: {
    fontFamily: fonts.bodyExtraBold,
    fontSize: 13.5,
    color: colors.textSoft,
  },
  track: {
    width: 56,
    height: 6,
    borderRadius: 3,
    overflow: 'hidden',
    backgroundColor: colors.border,
  },
  fill: {
    height: 6,
    borderRadius: 3,
  },
  tick: {
    width: 26,
    height: 26,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 13,
    backgroundColor: colors.success,
  },
  savedRow: {
    marginTop: 6,
    paddingTop: 14,
    borderTopWidth: 2,
    borderTopColor: colors.surfaceMuted,
  },
  bookmark: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 24,
    backgroundColor: colors.surfaceMuted,
  },
});
