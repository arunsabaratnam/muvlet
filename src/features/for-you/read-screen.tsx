import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import { coachColors, colors, fonts } from '@/constants/theme';
import { BackLink } from '@/features/progress/back-link';
import { CoachFace, CoachStill } from '@/features/today/coach-face';
import { Press } from '@/features/today/press';

import { askHref, type ReadFrom } from './links';
import { MissingRead } from './missing-read';
import { COACH_NAMES, isReadId, READS, readingMinutes, type ReadId } from './reads';
import { useForYou } from './store';

const BACK_LABELS: Record<Exclude<ReadFrom, 'coach'>, string> = {
  today: 'Today',
  'for-you': 'For you',
  saved: 'Saved',
};

/** One read, start to finish, ending with one button to ask its coach about it. */
export default function ReadScreen() {
  const { id, from } = useLocalSearchParams<{ id?: string; from?: string }>();
  if (!isReadId(id)) return <MissingRead />;
  return <Read id={id} from={from} />;
}

function Read({ id, from }: { id: ReadId; from?: string }) {
  const { isSaved, toggleSaved, open, markRead, isRead } = useForYou();
  const [showSources, setShowSources] = useState(false);

  // A read counts once its "One thing to remember" box is half in view.
  const view = useRef({ top: 0, height: 0, rememberAt: Infinity });
  const check = () => {
    const { top, height, rememberAt } = view.current;
    if (height && top + height >= rememberAt && !isRead(id)) markRead(id);
  };
  useEffect(() => {
    open(id);
  }, [open, id]);

  const read = READS[id];
  const name = COACH_NAMES[read.coach];
  const tint = coachColors[read.coach];
  const saved = isSaved(id);
  // Opened from a coach's page, the back link names the coach.
  const back =
    from === 'coach'
      ? name
      : from && Object.hasOwn(BACK_LABELS, from)
        ? BACK_LABELS[from as keyof typeof BACK_LABELS]
        : 'For you';

  return (
    <SafeAreaView edges={['top']} style={styles.screen}>
      <ScrollView
        testID="read-scroll"
        contentContainerStyle={styles.content}
        scrollEventThrottle={100}
        onLayout={(event) => {
          view.current.height = event.nativeEvent.layout.height;
          check();
        }}
        onScroll={(event) => {
          view.current.top = event.nativeEvent.contentOffset.y;
          view.current.height = event.nativeEvent.layoutMeasurement.height || view.current.height;
          check();
        }}>
        <View style={styles.bar}>
          <BackLink label={back} fallback="/today/for-you" />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Save this read"
            accessibilityState={{ selected: saved }}
            onPress={() => toggleSaved(id)}
            style={({ pressed }) => [styles.save, pressed && styles.pressed]}>
            <Svg width={22} height={22} viewBox="0 0 24 24">
              <Path
                d="M7 4h10v16l-5-3.5L7 20z"
                fill={saved ? colors.text : 'none'}
                stroke={colors.text}
                strokeWidth={2}
                strokeLinejoin="round"
              />
            </Svg>
          </Pressable>
        </View>

        <View style={styles.head}>
          <View style={[styles.art, { backgroundColor: tint.wash }]}>
            <CoachStill coach={read.coach} size={130} zoom={0.85} />
          </View>
          <Text style={styles.meta}>
            {name} · {readingMinutes(read)} min read
          </Text>
          <Text accessibilityRole="header" style={styles.title}>
            {read.title}
          </Text>
        </View>

        <Text style={styles.lead}>{read.lead}</Text>

        {read.sections.map((section) => (
          <View key={section.heading} style={styles.section}>
            <Text accessibilityRole="header" style={styles.heading}>
              {section.heading}
            </Text>
            <Text style={styles.body}>{section.body}</Text>
          </View>
        ))}

        <View
          testID="remember"
          onLayout={(event) => {
            const { y, height } = event.nativeEvent.layout;
            view.current.rememberAt = y + height / 2;
            check();
          }}
          style={[styles.remember, { backgroundColor: tint.wash }]}>
          <Text style={[styles.rememberLabel, { color: tint.text }]}>One thing to remember</Text>
          <Text style={styles.rememberLine}>{read.remember}</Text>
        </View>

        <Press
          accessibilityRole="button"
          onPress={() => router.push(askHref(id))}
          style={styles.ask}>
          <CoachFace coach={read.coach} size={36} zoom={1.3} tint={colors.surfaceMuted} />
          <Text style={styles.askText}>Ask {name} about this</Text>
        </Press>

        {read.reviewer || read.sources.length ? (
          <View style={styles.foot}>
            {read.reviewer ? <Text style={styles.footText}>Reviewed by {read.reviewer}</Text> : null}
            {read.sources.length ? (
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ expanded: showSources }}
                onPress={() => setShowSources((open) => !open)}
                hitSlop={8}
                style={styles.sourcesButton}>
                <Text style={styles.sourcesLink}>Sources</Text>
              </Pressable>
            ) : null}
            {showSources
              ? read.sources.map((source) => (
                  <Text key={source} style={styles.source}>
                    {source}
                  </Text>
                ))
              : null}
          </View>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.surface,
  },
  content: {
    gap: 22,
    paddingHorizontal: 22,
    paddingTop: 12,
    paddingBottom: 40,
  },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginHorizontal: -6,
  },
  save: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {
    opacity: 0.6,
  },
  head: {
    gap: 14,
  },
  art: {
    height: 140,
    alignItems: 'center',
    justifyContent: 'flex-end',
    borderRadius: 20,
    overflow: 'hidden',
  },
  meta: {
    fontFamily: fonts.bodyBold,
    fontSize: 14,
    color: colors.textMuted,
  },
  title: {
    fontFamily: fonts.headingHeavy,
    fontSize: 30,
    lineHeight: 34,
    letterSpacing: -0.4,
    color: colors.text,
  },
  lead: {
    fontFamily: fonts.bodyBold,
    fontSize: 18,
    lineHeight: 27,
    color: colors.text,
  },
  section: {
    gap: 6,
  },
  heading: {
    fontFamily: fonts.heading,
    fontSize: 20,
    lineHeight: 25,
    color: colors.text,
  },
  body: {
    fontFamily: fonts.bodyMedium,
    fontSize: 17,
    lineHeight: 27,
    color: colors.text,
  },
  remember: {
    gap: 6,
    paddingVertical: 18,
    paddingHorizontal: 20,
    borderRadius: 18,
  },
  rememberLabel: {
    fontFamily: fonts.bodyExtraBold,
    fontSize: 13,
  },
  rememberLine: {
    fontFamily: fonts.heading,
    fontSize: 19,
    lineHeight: 25,
    color: colors.text,
  },
  ask: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    paddingHorizontal: 16,
    borderRadius: 999,
    backgroundColor: colors.text,
  },
  askText: {
    fontFamily: fonts.bodyExtraBold,
    fontSize: 17,
    color: colors.onPrimary,
  },
  foot: {
    alignItems: 'center',
    gap: 8,
  },
  footText: {
    fontFamily: fonts.bodySemiBold,
    fontSize: 13,
    color: colors.textMuted,
  },
  sourcesButton: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  sourcesLink: {
    fontFamily: fonts.bodySemiBold,
    fontSize: 13,
    color: colors.textMuted,
  },
  source: {
    alignSelf: 'stretch',
    fontFamily: fonts.bodyMedium,
    fontSize: 13,
    lineHeight: 19,
    color: colors.textMuted,
  },
});
