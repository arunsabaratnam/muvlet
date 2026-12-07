import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Path, Rect } from 'react-native-svg';

import { colors, fonts, stopColors } from '@/constants/theme';
import { BackIcon } from '@/features/onboarding/icons';
import { CoachFace } from '@/features/today/coach-face';

import { readHref } from './links';
import { MissingRead } from './missing-read';
import { COACH_NAMES, isReadId, READS, type Question, type ReadId } from './reads';
import { useForYou } from './store';

// How long the coach "types" before an answer shows.
const TYPING_MS = 600;

/** Back to the read, or to it fresh when Ask was opened straight from a link. */
function backToRead(id: ReadId) {
  if (router.canGoBack()) router.back();
  else router.replace(readHref(id, 'for-you'));
}

/** Ask a read's coach one of its three questions. Answers are written ahead of time. */
export default function AskScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  if (!isReadId(id)) return <MissingRead />;
  return <Ask id={id} />;
}

function Ask({ id }: { id: ReadId }) {
  const read = READS[id];
  const name = COACH_NAMES[read.coach];
  const reduceMotion = useReducedMotion();
  const { queue, isRead } = useForYou();
  const [asked, setAsked] = useState<number[]>([]);
  const [choosing, setChoosing] = useState(true);
  const [typing, setTyping] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const left = read.questions.map((_, index) => index).filter((index) => !asked.includes(index));

  const pick = (index: number) => {
    // A quick double tap asks once.
    setAsked((now) => (now.includes(index) ? now : [...now, index]));
    // Some questions pick the next day's read.
    const next = read.questions[index].leadsTo;
    if (next && !isRead(next)) queue(next);
    setChoosing(false);
    if (reduceMotion) return;
    setTyping(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setTyping(false), TYPING_MS);
  };

  const questions = (
    <View style={styles.questions}>
      {left.map((index) => (
        <Pressable
          key={index}
          accessibilityRole="button"
          onPress={() => pick(index)}
          style={({ pressed }) => [styles.question, pressed && styles.pressed]}>
          <Text style={styles.questionText}>{read.questions[index].question}</Text>
        </Pressable>
      ))}
    </View>
  );

  return (
    <SafeAreaView edges={['top']} style={styles.screen}>
      <View style={styles.bar}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Back to the read"
          onPress={() => backToRead(id)}
          style={({ pressed }) => [styles.back, pressed && styles.pressed]}>
          <BackIcon color={colors.primary} size={22} />
        </Pressable>
        <Text accessibilityRole="header" style={styles.name}>
          {name}
        </Text>
      </View>

      <ScrollView contentContainerStyle={[styles.content, !asked.length && styles.empty]}>
        {asked.length === 0 ? (
          <>
            <View style={styles.hello}>
              <CoachFace coach={read.coach} size={88} zoom={1.1} />
              <Text style={styles.helloTitle}>Ask me about this read</Text>
            </View>
            {questions}
          </>
        ) : (
          <>
            {asked.map((index, order) => {
              const question = read.questions[index];
              const waiting = typing && order === asked.length - 1;
              return (
                <View key={index} style={styles.turn}>
                  <Text testID="asked" style={styles.bubble}>
                    {question.question}
                  </Text>
                  <View style={styles.reply}>
                    <CoachFace coach={read.coach} size={32} zoom={1.25} />
                    {waiting ? (
                      <Typing name={name} />
                    ) : (
                      <Reply
                        id={id}
                        question={question}
                        tomorrow={
                          question.leadsTo && !isRead(question.leadsTo) ? question.leadsTo : undefined
                        }
                      />
                    )}
                  </View>
                </View>
              );
            })}
            {typing ? null : choosing ? (
              questions
            ) : left.length ? (
              <Pressable
                accessibilityRole="button"
                onPress={() => setChoosing(true)}
                hitSlop={8}
                style={({ pressed }) => [styles.more, pressed && styles.pressed]}>
                <Text style={styles.moreText}>Ask something else</Text>
              </Pressable>
            ) : null}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

type ReplyProps = {
  id: ReadId;
  question: Question;
  /** The read this question picked for the next day. */
  tomorrow?: ReadId;
};

function Reply({ id, question, tomorrow }: ReplyProps) {
  if (question.kind === 'stop') {
    return (
      <View style={styles.answer}>
        <Text style={styles.stopTitle}>Let&apos;s stop for now.</Text>
        <Text style={styles.answerText}>{question.answer}</Text>
        <Text style={styles.urgent}>{question.urgent}</Text>
      </View>
    );
  }
  return (
    <View style={styles.answer}>
      <Text style={styles.answerText}>{question.answer}</Text>
      <Pressable
        accessibilityRole="link"
        onPress={() => backToRead(id)}
        style={({ pressed }) => [styles.from, pressed && styles.pressed]}>
        <Text style={styles.fromText}>From the read: {question.from}</Text>
      </Pressable>
      {tomorrow ? (
        <View style={styles.tomorrow}>
          <Svg width={22} height={22} viewBox="0 0 24 24">
            <Rect x={4} y={5} width={16} height={15} rx={3} fill="none" stroke={colors.textSoft} strokeWidth={2} />
            <Path d="M4 10h16M9 3v4M15 3v4" fill="none" stroke={colors.textSoft} strokeWidth={2} strokeLinecap="round" />
          </Svg>
          <View style={styles.tomorrowText}>
            <Text style={styles.tomorrowLabel}>Tomorrow in For you:</Text>
            <Text style={styles.tomorrowTitle}>{READS[tomorrow].title}</Text>
          </View>
        </View>
      ) : null}
    </View>
  );
}

function Typing({ name }: { name: string }) {
  return (
    <View accessible accessibilityLabel={`${name} is typing`} style={styles.typing}>
      <View style={styles.dot} />
      <View style={styles.dot} />
      <View style={styles.dot} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.surface,
  },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 4,
  },
  back: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {
    opacity: 0.6,
  },
  name: {
    fontFamily: fonts.heading,
    fontSize: 18,
    color: colors.text,
  },
  content: {
    flexGrow: 1,
    gap: 16,
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 32,
  },
  // Nothing asked yet: the coach and the questions sit in the middle.
  empty: {
    justifyContent: 'center',
    gap: 22,
  },
  hello: {
    alignItems: 'center',
    gap: 10,
  },
  helloTitle: {
    fontFamily: fonts.headingHeavy,
    fontSize: 23,
    lineHeight: 28,
    color: colors.text,
    textAlign: 'center',
  },
  questions: {
    gap: 8,
  },
  question: {
    minHeight: 52,
    justifyContent: 'center',
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 16,
    borderWidth: 2,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  questionText: {
    fontFamily: fonts.bodyBold,
    fontSize: 16,
    lineHeight: 21,
    color: colors.text,
  },
  turn: {
    gap: 16,
  },
  bubble: {
    alignSelf: 'flex-end',
    maxWidth: '82%',
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    borderBottomRightRadius: 6,
    borderBottomLeftRadius: 20,
    overflow: 'hidden',
    backgroundColor: colors.text,
    fontFamily: fonts.bodySemiBold,
    fontSize: 16,
    lineHeight: 22,
    color: colors.onPrimary,
  },
  reply: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  answer: {
    flex: 1,
    gap: 10,
  },
  answerText: {
    fontFamily: fonts.bodyMedium,
    fontSize: 17,
    lineHeight: 25,
    color: colors.text,
  },
  // Quiet, so "Ask something else" stays the one thing to tap next.
  from: {
    alignSelf: 'flex-start',
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 12,
    borderRadius: 999,
    backgroundColor: colors.surfaceMuted,
  },
  fromText: {
    fontFamily: fonts.bodyBold,
    fontSize: 13,
    color: colors.textSoft,
  },
  tomorrow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 16,
    borderWidth: 2,
    borderColor: colors.border,
  },
  tomorrowText: {
    flex: 1,
    gap: 1,
  },
  tomorrowLabel: {
    fontFamily: fonts.bodySemiBold,
    fontSize: 13.5,
    color: colors.textMuted,
  },
  tomorrowTitle: {
    fontFamily: fonts.bodyExtraBold,
    fontSize: 15,
    color: colors.text,
  },
  stopTitle: {
    fontFamily: fonts.heading,
    fontSize: 20,
    lineHeight: 25,
    color: colors.text,
  },
  urgent: {
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 14,
    overflow: 'hidden',
    backgroundColor: stopColors.wash,
    fontFamily: fonts.bodyBold,
    fontSize: 15.5,
    lineHeight: 22,
    color: stopColors.ink,
  },
  typing: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    height: 32,
  },
  dot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: colors.textFaint,
  },
  more: {
    alignSelf: 'flex-start',
    minHeight: 44,
    justifyContent: 'center',
    marginLeft: 42,
  },
  moreText: {
    fontFamily: fonts.bodyExtraBold,
    fontSize: 15,
    color: colors.primaryPressed,
  },
});
