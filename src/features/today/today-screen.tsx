import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useEffectEvent, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  FadeInDown,
  FadeOut,
  useAnimatedReaction,
  useAnimatedRef,
  useAnimatedStyle,
  useScrollOffset,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';

import { colors, fonts } from '@/constants/theme';
import { dayKey, dayStateOf } from '@/features/for-you/pick';
import { useForYou } from '@/features/for-you/store';
import { useToday } from '@/features/nutrition/log/dates';
import { proteinTile } from '@/features/nutrition/log/protein-today';
import { useLoggedProtein } from '@/features/nutrition/log/store';
import { useNutritionSettings } from '@/features/nutrition/settings-store';

import { AskPill } from './ask-pill';
import { CoachCard } from './coach-card';
import { CoachFace } from './coach-face';
import {
  daySections,
  FIRST_DAY_PROTEIN,
  formatDay,
  greeting,
  MOCK_NAME,
  nextWorkoutDay,
  proteinToday,
  skyPhase,
  thisWeek,
  tomorrowText,
} from './day';
import { DayPath, MOVE } from './day-path';
import { CARD_COACH, DAYS, type Day, type DayKey } from './days';
import { FloatingStart } from './floating-start';
import { ForYou } from './for-you';
import { LevelCard } from './level-card';
import { PreviewSheet } from './preview-sheet';
import { Sky, SKY_HEIGHT } from './sky';
import { Tiles } from './tiles';
import { TryDaySheet } from './try-day-sheet';
import { useDay } from './use-day';

type TodayScreenProps = {
  /** Whether Today is the tab showing; only then does it set the status bar. */
  focused?: boolean;
  /** Straight after onboarding: opens on a new member's first day. */
  first?: boolean;
};

export default function TodayScreen({ focused = true, first = false }: TodayScreenProps) {
  const [dayKey, setDayKey] = useState<DayKey>(first ? 'first' : 'normal');
  const [trying, setTrying] = useState(false);

  return (
    <View style={styles.screen}>
      {/* A fresh Today for each day tried. */}
      <TodayDay
        key={dayKey}
        start={DAYS[dayKey]}
        focused={focused}
        // Development builds can open Today on other days to check them.
        onTryDay={__DEV__ ? () => setTrying(true) : undefined}
      />
      {__DEV__ ? (
        <TryDaySheet
          visible={trying}
          current={dayKey}
          onPick={(key) => {
            setTrying(false);
            setDayKey(key);
          }}
          onClose={() => setTrying(false)}
        />
      ) : null}
    </View>
  );
}

type TodayDayProps = {
  start: Day;
  focused: boolean;
  onTryDay?: () => void;
};

function TodayDay({ start, focused, onTryDay }: TodayDayProps) {
  const now = useNow(start.at);
  const phase = skyPhase(now);
  const insets = useSafeAreaInsets();
  const minutes = now.getHours() * 60 + now.getMinutes();
  const day = useDay(start, minutes);

  // For you picks today's read from the kind of day this is.
  const { setDay } = useForYou();
  const date = dayKey(now);
  const state = dayStateOf(day.steps, day.paused);
  const first = !!start.first;
  useEffect(() => {
    setDay({ date, state, first });
  }, [setDay, date, state, first]);
  const { next, say } = day;

  // The real day (on the phone's own clock) counts what the food log says was eaten today,
  // against Food's protein target. Days tried from the list keep the mockup's numbers.
  const { settings } = useNutritionSettings();
  const real = start.at === undefined;
  // Food's own idea of today, which moves at midnight rather than on Today's next minute tick.
  const foodToday = useToday();
  const logged = useLoggedProtein(real ? foodToday : date);
  // Back on Today after a read that failed: try again.
  const retryIfFailed = useEffectEvent(() => {
    if (logged.error) logged.retry();
  });
  useEffect(() => {
    if (focused) retryIfFailed();
  }, [focused]);
  const protein = real
    ? logged.error
      ? null
      : !logged.loaded
        ? 'loading'
        : proteinTile(logged.eaten, settings.targets?.protein ?? null)
    : // A first day starts in the evening, so it asks only for dinner's protein.
      proteinToday(day.steps, start.protein, start.first ? FIRST_DAY_PROTEIN : undefined);
  const scrollRef = useAnimatedRef();
  const offset = useScrollOffset(scrollRef);
  const workoutRef = useAnimatedRef();
  const starting = useSharedValue(false);
  const workout = day.steps.find((step) => step.id === 'workout');
  const laterDay = nextWorkoutDay(now, day.week);

  // Once the page scrolls up to the status bar, a strip of page colour goes behind the clock.
  const [covered, setCovered] = useState(false);
  useAnimatedReaction(
    () => offset.get() >= SKY_HEIGHT,
    (now, was) => {
      if (was !== null && now !== was) scheduleOnRN(setCovered, now);
    },
  );
  const coverStyle = useAnimatedStyle(() => ({
    opacity: withTiming(offset.value >= SKY_HEIGHT ? 1 : 0, { duration: 150 }),
  }));

  return (
    <>
      {focused ? <StatusBar style={phase === 'night' && !covered ? 'light' : 'dark'} /> : null}
      <Animated.ScrollView ref={scrollRef} contentContainerStyle={styles.content}>
        <Sky
          phase={phase}
          date={formatDay(now)}
          greeting={greeting(now, MOCK_NAME)}
          initial={MOCK_NAME[0]}
          coach={say?.coach ?? (day.card && CARD_COACH[day.card]) ?? next?.coach ?? 'luna'}
          say={say}
          offset={offset}
          onAvatarPress={() => router.push('/today/account')}
          onAvatarLongPress={onTryDay}
        />
        <View style={styles.page}>
          <Animated.View entering={riseIn(0)}>
            <LevelCard
              points={day.points}
              hint={day.levelUp}
              hot={day.hot}
              gain={day.gain}
            />
          </Animated.View>
          {day.card ? (
            <Animated.View entering={riseIn(1)} exiting={FadeOut.duration(250)}>
              <CoachCard card={day.card} pausedUntil={day.week.pausedUntil} onAct={day.act} />
            </Animated.View>
          ) : null}
          <Animated.View entering={riseIn(1)} layout={MOVE}>
            <DayPath
              sections={daySections(day.steps, minutes)}
              steps={day.steps}
              now={minutes}
              paused={day.paused}
              next={next}
              openId={day.openId}
              justDone={day.justDone}
              expanded={day.expanded}
              workoutRef={workoutRef}
              onOpen={day.open}
              onPreview={day.openPreview}
              onFinish={day.finish}
              onSkip={day.skip}
              onUndo={day.undo}
              laterDay={laterDay}
              onLater={(step) => day.putOff(step, laterDay)}
              onToggleSection={day.toggleSection}
              // A first day ends with a look at tomorrow.
              tomorrow={start.first ? tomorrowText(now, day.week) : undefined}
            />
          </Animated.View>
          {day.steps.some((step) => step.doneAt === undefined) ? null : (
            <Animated.View entering={riseIn(0)} layout={MOVE} style={styles.allDone}>
              <CoachFace coach="luna" size={40} />
              <Text style={styles.allDoneText}>
                {minutes >= 20 * 60
                  ? `That's everything for today. Sleep well, ${MOCK_NAME}.`
                  : `All done for today. Nice work, ${MOCK_NAME}.`}
              </Text>
            </Animated.View>
          )}
          {/* These slide along as the day above changes size. */}
          <Animated.View entering={riseIn(2)} layout={MOVE}>
            <Tiles
              protein={protein}
              week={thisWeek(now, day.week, workout)}
            />
          </Animated.View>
          <Animated.View entering={riseIn(3)} layout={MOVE}>
            <ForYou />
          </Animated.View>
        </View>
      </Animated.ScrollView>
      <Animated.View
        pointerEvents="none"
        style={[styles.cover, { height: insets.top }, coverStyle]}
      />
      {workout ? (
        <FloatingStart
          workout={workout}
          // While its big card is on Today, and no sheet is over it.
          live={
            workout.doneAt === undefined && (day.openId ?? next?.id) === workout.id && !day.preview
          }
          scrollRef={scrollRef}
          offset={offset}
          topInset={insets.top}
          cardRef={workoutRef}
          showing={starting}
          onStart={day.finish}
        />
      ) : null}
      <AskPill offset={offset} crowded={starting} />
      <PreviewSheet step={day.preview} onStart={day.startPreview} onClose={day.closePreview} />
    </>
  );
}

/** Cards rise in one after another when Today first opens. */
function riseIn(order: number) {
  return FadeInDown.duration(450)
    .delay(order * 40)
    .easing(Easing.out(Easing.cubic));
}

/**
 * The time now, updated every minute so the sky and greeting change on time. A day tried
 * at a fixed moment stays there.
 */
function useNow(fixed?: Date) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    if (fixed) return;
    const timer = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(timer);
  }, [fixed]);
  return fixed ?? now;
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  cover: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    backgroundColor: colors.background,
  },
  // Room at the bottom for the floating Start.
  content: {
    paddingBottom: 80,
  },
  page: {
    gap: 20,
    paddingHorizontal: 20,
  },
  allDone: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  allDoneText: {
    flex: 1,
    fontFamily: fonts.bodyBold,
    fontSize: 14,
    color: colors.textMuted,
  },
});
