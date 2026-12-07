import { StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { coachColors, colors, fonts } from '@/constants/theme';
import { CoachFace, CoachStill } from '@/features/today/coach-face';
import { Press } from '@/features/today/press';

import { COACH_NAMES, READS, readingMinutes, type ReadId } from './reads';
import { useForYou } from './store';

const WEEKDAYS = 'Sunday Monday Tuesday Wednesday Thursday Friday Saturday'.split(' ');

/** "New reads Monday", or a softer line when nothing is planned yet. */
export function nextReadsLine(next: string | null) {
  if (!next) return 'More reads on the way';
  const [year, month, day] = next.split('-').map(Number);
  return `New reads ${WEEKDAYS[new Date(year, month - 1, day).getDay()]}`;
}

/** "Axel · 1 min", with " · Read" once it's read. */
export function readMeta(id: ReadId, done = false) {
  const read = READS[id];
  return `${COACH_NAMES[read.coach]} · ${readingMinutes(read)} min${done ? ' · Read' : ''}`;
}

type TodayCardViewProps = {
  /** Small on Today, with the picture beside the words; large on For you, with it on top. */
  size: 'small' | 'large';
  onOpen: (id: ReadId) => void;
};

/** Today's one read: to read, read, or nothing left. The same card on Today and For you. */
export function TodayCardView({ size, onOpen }: TodayCardViewProps) {
  const { today } = useForYou();
  const large = size === 'large';

  if (today.kind === 'caught-up') {
    return (
      <View style={[styles.card, large ? styles.large : styles.small]}>
        <View style={[styles.art, large ? styles.artLarge : styles.artSmall, styles.coaches]}>
          {(['rex', 'axel', 'luna', 'sage'] as const).map((coach) => (
            <CoachFace
              key={coach}
              coach={coach}
              size={large ? 52 : 36}
              zoom={1.15}
              tint={colors.surface}
            />
          ))}
        </View>
        <View style={styles.words}>
          <Text style={[styles.title, large && styles.titleLarge]}>You&apos;re all caught up</Text>
          <Text style={[styles.meta, large && styles.metaLarge]}>{nextReadsLine(today.next)}</Text>
        </View>
      </View>
    );
  }

  const read = READS[today.id];
  const meta = readMeta(today.id, today.done);
  return (
    <Press
      accessibilityRole="link"
      accessibilityLabel={`${read.title}, ${meta}`}
      onPress={() => onOpen(today.id)}
      style={[styles.card, large ? styles.large : styles.small]}>
      <View>
        <View
          style={[
            styles.art,
            large ? styles.artLarge : styles.artSmall,
            { backgroundColor: coachColors[read.coach].wash },
          ]}>
          <CoachStill coach={read.coach} size={large ? 112 : 88} zoom={large ? 0.85 : 0.9} />
        </View>
        {today.done ? (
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
        ) : null}
      </View>
      <View style={styles.words}>
        <Text style={[styles.title, large && styles.titleLarge]}>{read.title}</Text>
        <Text style={[styles.meta, large && styles.metaLarge]}>{meta}</Text>
      </View>
    </Press>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 22,
    borderWidth: 2,
    borderBottomWidth: 6,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  small: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 10,
    paddingLeft: 10,
    paddingRight: 14,
  },
  large: {
    gap: 14,
    paddingTop: 8,
    paddingHorizontal: 8,
    paddingBottom: 18,
    borderRadius: 24,
  },
  art: {
    alignItems: 'center',
    justifyContent: 'flex-end',
    borderRadius: 16,
    overflow: 'hidden',
  },
  artSmall: {
    width: 96,
    height: 96,
  },
  artLarge: {
    height: 120,
    borderRadius: 18,
  },
  // Caught up: the four coaches in place of the picture.
  coaches: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignContent: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: colors.surfaceMuted,
  },
  // Inside the picture's corner, the same size as the ticks on a coach's page.
  tick: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 28,
    height: 28,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 14,
    backgroundColor: colors.success,
  },
  words: {
    flex: 1,
    gap: 4,
    paddingHorizontal: 2,
  },
  title: {
    fontFamily: fonts.heading,
    fontSize: 18,
    lineHeight: 22,
    color: colors.text,
  },
  titleLarge: {
    paddingHorizontal: 8,
    fontFamily: fonts.headingHeavy,
    fontSize: 21,
    lineHeight: 26,
    letterSpacing: -0.2,
  },
  meta: {
    paddingHorizontal: 2,
    fontFamily: fonts.bodySemiBold,
    fontSize: 13.5,
    color: colors.textMuted,
  },
  metaLarge: {
    paddingHorizontal: 10,
  },
});
