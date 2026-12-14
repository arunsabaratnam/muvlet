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

import { Button } from '@/components/ui/button';
import { colors, fonts } from '@/constants/theme';
import { useOptionalAuth } from '@/features/account/auth-provider';
import { dayKey, dayStateOf } from '@/features/for-you/pick';
import { useForYou } from '@/features/for-you/store';
import { today as dayOf, useToday } from '@/features/nutrition/log/dates';
import { proteinTile } from '@/features/nutrition/log/protein-today';
import { useLoggedProtein } from '@/features/nutrition/log/store';
import { useNutritionSettings } from '@/features/nutrition/settings-store';
import { useOptionalWorkouts } from '@/features/workouts/data/store';
import { useStartWorkout } from '@/features/workouts/logger/start-workout';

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
  type Step,
} from './day';
import { DayPath, MOVE } from './day-path';
import { CARD_COACH, DAYS, type Day, type DayKey } from './days';
import { FloatingStart } from './floating-start';
import { ForYou } from './for-you';
import { LevelCard } from './level-card';
import { PreviewSheet } from './preview-sheet';
import { nextWorkoutOf, realDay } from './real-day';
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
  // A day picked from Try a day; otherwise the real day from the plan, when there is one.
  const [tried, setTried] = useState<DayKey | null>(null);
  const [trying, setTrying] = useState(false);
  const real = useRealDay();
  const fixture = tried ?? (first ? 'first' : 'normal');
  // The sample days only for Try a day, or where there's no workouts store (Today's own tests).
  const showReal = !tried && real !== null;
  const dayKey = showReal ? real.key : fixture;

  return (
    <View style={styles.screen}>
      {/* A fresh Today for each day tried, and each real day; a finished workout doesn't remount it. */}
      <TodayDay
        key={dayKey}
        start={showReal ? real.day : DAYS[fixture]}
        real={showReal ? real : null}
        focused={focused}
        // Development builds can open Today on other days to check them.
        onTryDay={__DEV__ ? () => setTrying(true) : undefined}
      />
      {__DEV__ ? (
        <TryDaySheet
          visible={trying}
          current={tried ?? fixture}
          onPick={(key) => {
            setTrying(false);
            setTried(key);
          }}
          onClose={() => setTrying(false)}
        />
      ) : null}
    </View>
  );
}

/** Today from the person's plan, with what it needs to stay in step with their workouts. */
type RealToday = {
  day: Day;
  /**
   * Changes when today's shape does (the date, the plan, which workout, whether there is one,
   * the chosen days), not when its workout is started or finished.
   */
  key: string;
  /** The workout Today shows, to start. */
  workoutId: string | null;
  /** Its step as it is now, for the mounted day to follow. */
  step: Step | undefined;
  points: number;
  live: boolean;
  /** The person's first name, if they gave one. */
  name: string | null;
  initial: string;
};

const minutesOf = (date: Date) => date.getHours() * 60 + date.getMinutes();

/** The real day from the workouts store (with or without a plan), or null without a store. */
function useRealDay(): RealToday | null {
  const store = useOptionalWorkouts();
  const auth = useOptionalAuth();
  const current = useToday();
  const now = useNow();
  if (!store) return null;
  const { plan, schedule, sessions, content, profile, live, points } = store;
  // A plan workout finished today stays Today's workout, though the schedule has moved on.
  const doneToday = plan
    ? sessions.find(
        (s) => dayOf(new Date(s.startedAt)) === current && s.userProgramId === plan.id && plan.workouts.some((w) => w.id === s.userWorkoutId),
      )
    : undefined;
  const first = sessions.length === 0;
  const next = nextWorkoutOf(plan, schedule, content, first, doneToday?.userWorkoutId ?? schedule.next?.id);
  const doneAt = doneToday ? minutesOf(new Date(doneToday.finishedAt)) : undefined;
  const action = live ? 'Resume' : 'Start workout';
  const started = plan ? new Date(plan.startedAt) : null;
  const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7));
  const joinedToday = started !== null && dayOf(started) === current;
  const day = realDay({
    now,
    schedule,
    next,
    doneAt,
    time: profile.time,
    points,
    first,
    joinedToday,
    joinedThisWeek: started !== null && started.getTime() >= monday.getTime(),
    daysChosen: profile.days,
    workoutTime: content.config.workoutTime,
  });
  const steps = day.steps.map((s) => (s.id === 'workout' ? { ...s, action } : s));
  const step = steps.find((s) => s.id === 'workout');
  const user = auth?.status === 'signedIn' ? auth.user : null;
  const name = user?.name?.trim().split(/\s+/)[0] || null;
  return {
    day: { ...day, steps },
    key: ['real', current, plan?.id ?? 'none', next?.workoutId ?? '-', step ? 'workout' : 'rest', profile.days.join(''), joinedToday].join(':'),
    workoutId: next?.workoutId ?? null,
    step,
    points,
    live: live !== null,
    name,
    initial: (name ?? user?.email ?? '').charAt(0).toUpperCase(),
  };
}

type TodayDayProps = {
  start: Day;
  real: RealToday | null;
  focused: boolean;
  onTryDay?: () => void;
};

function TodayDay({ start, real, focused, onTryDay }: TodayDayProps) {
  const now = useNow(start.at);
  const phase = skyPhase(now);
  const insets = useSafeAreaInsets();
  const minutes = now.getHours() * 60 + now.getMinutes();
  const day = useDay(start, minutes);
  const { start: startWorkout, prompt } = useStartWorkout();
  const name = real ? real.name : MOCK_NAME;
  const initial = real ? real.initial : MOCK_NAME[0];

  // The real workout finished, started, edited or earned points elsewhere: the step follows.
  const syncWorkout = useEffectEvent(() => {
    if (real) day.syncWorkout({ step: real.step, points: real.points });
  });
  const latest = real ? JSON.stringify([real.step, real.points]) : '';
  useEffect(() => {
    syncWorkout();
  }, [latest]);

  /** The workout's button starts the real workout (or opens the one running); other steps tick. */
  const finishStep = (step: Step) => {
    if (step.id === 'workout' && step.real) {
      if (real?.live) router.push('/workout');
      else if (real?.workoutId) startWorkout({ workoutId: real.workoutId });
      return;
    }
    day.finish(step);
  };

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
  const onClock = start.at === undefined;
  // Food's own idea of today, which moves at midnight rather than on Today's next minute tick.
  const foodToday = useToday();
  const logged = useLoggedProtein(onClock ? foodToday : date);
  // Back on Today after a read that failed: try again.
  const retryIfFailed = useEffectEvent(() => {
    if (logged.error) logged.retry();
  });
  useEffect(() => {
    if (focused) retryIfFailed();
  }, [focused]);
  const protein = onClock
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
          greeting={greeting(now, name)}
          initial={initial}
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
          {start.firstOffer && real?.workoutId ? (
            <Animated.View entering={riseIn(1)} style={styles.offer}>
              <Text style={styles.offerText}>{`Your first workout is ${start.firstOffer.nextDay}`}</Text>
              <Button title="Do it today" onPress={() => startWorkout({ workoutId: real.workoutId! })} />
            </Animated.View>
          ) : null}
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
              onFinish={finishStep}
              onSkip={day.skip}
              onUndo={day.undo}
              laterDay={laterDay}
              // Moving the first workout is the mockup's; the real day has no "Not tonight".
              onLater={real ? undefined : (step) => day.putOff(step, laterDay)}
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
                  ? `That's everything for today. Sleep well${name ? `, ${name}` : ''}.`
                  : `All done for today. Nice work${name ? `, ${name}` : ''}.`}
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
          onStart={finishStep}
        />
      ) : null}
      <AskPill offset={offset} crowded={starting} />
      <PreviewSheet
        step={day.preview}
        onStart={(step) => {
          if (step.real) {
            day.closePreview();
            finishStep(step);
          } else day.startPreview(step);
        }}
        onClose={day.closePreview}
      />
      {prompt}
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
  offer: {
    gap: 12,
    padding: 16,
    borderRadius: 22,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  offerText: {
    fontFamily: fonts.bodyExtraBold,
    fontSize: 17,
    color: colors.text,
  },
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
