import { act, fireEvent, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { useEffect, useState, type ReactNode } from 'react';
import { Pressable, Text } from 'react-native';
import 'react-native-gesture-handler/jestSetup';

import { forYouHref, readHref } from '@/features/for-you/links';
import { READS, readingMinutes } from '@/features/for-you/reads';
import { ForYouProvider } from '@/features/for-you/store';
import { useFoodLog } from '@/features/nutrition/log/store';
import { failing, foodDb, mealOn, quickItem, readsFailUntilRecovered, renderFood, slowReads } from '@/features/nutrition/test-utils';
import { DEFAULT_ANSWERS } from '@/features/onboarding/answers';
import { FINISHED_KEY, OnboardingFinishedProvider } from '@/features/onboarding/finished';
import { saveAnswers } from '@/features/onboarding/saved-answers';
import { getActivePlan, startPlan } from '@/features/workouts/data/plan-repo';
import { finishSession, getLiveSession, startLiveSession } from '@/features/workouts/data/session-repo';
import { useWorkouts, WorkoutsProvider, type WorkoutsStore } from '@/features/workouts/data/store';
import { emptySession } from '@/features/workouts/logger/model';
import { setJson } from '@/lib/db/kv';

import TodayScreen from './today-screen';

jest.mock('react-native-worklets', () => jest.requireActual('react-native-worklets/src/mock'));
jest.mock('react-native-reanimated', () => ({
  ...jest.requireActual('react-native-reanimated/mock'),
  useReducedMotion: () => true,
}));
jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual('react-native-safe-area-context/jest/mock').default,
);
jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('expo-notifications', () => ({
  getPermissionsAsync: jest.fn(async () => ({ granted: false })),
  scheduleNotificationAsync: jest.fn(),
  cancelScheduledNotificationAsync: jest.fn(),
  SchedulableTriggerInputTypes: { DATE: 'date' },
}));
// Rive is native code that doesn't run in Jest.
jest.mock('@/features/welcome/coach', () => ({ Coach: () => null }));

beforeEach(() => {
  jest.useFakeTimers();
  jest.setSystemTime(new Date(2026, 8, 28, 17, 45));
});

afterEach(() => {
  jest.useRealTimers();
  jest.clearAllMocks();
});

type FoodSetup = Parameters<typeof renderFood>[1];

/** Today inside the app's Food providers (it reads the food log), opened and settled. */
async function renderToday(props: { first?: boolean } = {}, setup: FoodSetup = {}, extra?: ReactNode) {
  const rendered = await renderFood(
    <ForYouProvider>
      <TodayScreen {...props} />
      {extra}
    </ForYouProvider>,
    setup,
  );
  // The avatar's initial shows once the saved settings have loaded.
  await screen.findByText('A');
  return rendered;
}

const minutes = (id: keyof typeof READS) => readingMinutes(READS[id]);

async function wait(ms: number) {
  await act(async () => {
    jest.advanceTimersByTime(ms);
  });
}

test('shows the day, the greeting and the level', async () => {
  await renderToday();

  expect(screen.getByText('Monday, Sept 28')).toBeOnTheScreen();
  expect(screen.getByText('Good evening, Arun')).toBeOnTheScreen();
  expect(screen.getByText('Gym Rookie')).toBeOnTheScreen();
  expect(screen.getByText('2,080 / 2,200')).toBeOnTheScreen();
  expect(screen.queryByText('Push Day A takes you to Level 5')).not.toBeOnTheScreen();
});

test('lays the day out in sections, with breakfast already done', async () => {
  await renderToday();

  expect(screen.getByText('Morning')).toBeOnTheScreen();
  expect(screen.getByText('Breakfast · 28 g protein')).toBeOnTheScreen();
  expect(screen.queryByText('Breakfast logged')).not.toBeOnTheScreen();
  expect(screen.getByText('Evening')).toBeOnTheScreen();
  expect(screen.getByText('Before bed')).toBeOnTheScreen();
  expect(screen.getByText('Chest, shoulders and triceps')).toBeOnTheScreen();

  // The coach of the next step says their line, then it fades.
  await wait(700);
  expect(screen.getByText("Rex: Ready when you are. I'll time your rests.")).toBeOnTheScreen();
  await wait(6500);
  expect(screen.queryByText(/Ready when you are/)).not.toBeOnTheScreen();
});

test('finishing the workout earns its points and folds it into the chip', async () => {
  await renderToday();

  await fireEvent.press(screen.getByText('Start workout'));
  expect(screen.getByText('Push Day A done')).toBeOnTheScreen();
  expect(screen.getByText('Gym Regular')).toBeOnTheScreen();
  expect(screen.getByText('2,280 / 3,600')).toBeOnTheScreen();

  await wait(1100);
  expect(screen.queryByText('Push Day A done')).not.toBeOnTheScreen();
  expect(screen.getByText('Workout · 45 min')).toBeOnTheScreen();
  // Dinner is next, and now it's about recovery.
  expect(screen.getByText('Aim for 40 g protein after training')).toBeOnTheScreen();
  expect(screen.getByText("Level up! You're a Gym Regular now.")).toBeOnTheScreen();
  // The week and the reads move on too.
  expect(screen.getByText('1 of 3 workouts this week')).toBeOnTheScreen();
  expect(screen.getByText('Sore or hurt? How to tell')).toBeOnTheScreen();
});

// The real day is 28 September 2026, from the fake clock above.
const REAL_DAY = '2026-09-28';
const lunch = mealOn('Lunch', [quickItem('Chicken', 500, 40)], { day: REAL_DAY });

test('on the real day the tile counts the food log against the protein target', async () => {
  await renderToday({}, { overrides: { targets: { protein: 140 } }, seed: [lunch] });
  expect(await screen.findByText('100 g')).toBeOnTheScreen();
  expect(screen.getByText('protein left')).toBeOnTheScreen();
  expect(screen.getByLabelText('100 grams of protein left today')).toBeOnTheScreen();
});

test("Today's meal steps don't add to the real day's protein", async () => {
  await renderToday({}, { overrides: { targets: { protein: 140 } }, seed: [lunch] });
  expect(await screen.findByText('100 g')).toBeOnTheScreen();
  await fireEvent.press(screen.getByText('Snap your dinner'));
  await fireEvent.press(screen.getByText('Snap a photo'));
  expect(screen.getByText('100 g')).toBeOnTheScreen();
});

/** Logs a meal from elsewhere in the app, as Food would. */
function LogLunch() {
  const log = useFoodLog();
  return (
    <Pressable onPress={() => log.add(lunch)}>
      <Text>log lunch</Text>
    </Pressable>
  );
}

test('logging in Food updates the tile', async () => {
  await renderToday({}, { overrides: { targets: { protein: 140 } } }, <LogLunch />);
  expect(await screen.findByText('140 g')).toBeOnTheScreen();
  await fireEvent.press(screen.getByText('log lunch'));
  expect(await screen.findByText('100 g')).toBeOnTheScreen();
});

test('with no protein target the tile shows protein eaten today', async () => {
  await renderToday(
    {},
    { answers: { goal: 'Get stronger', sex: null, aboutDone: false, skippedAbout: true }, seed: [lunch] },
  );
  expect(await screen.findByText('40 g')).toBeOnTheScreen();
  expect(screen.getByText('protein today')).toBeOnTheScreen();
  expect(screen.getByLabelText('40 grams of protein today')).toBeOnTheScreen();
});

test('a log that can\'t be read shows a dash', async () => {
  await renderToday({}, { db: failing(await foodDb({ seed: [lunch] }), 'reads') });
  expect(await screen.findByLabelText("Protein left today isn't available")).toBeOnTheScreen();
  expect(screen.getByText('–')).toBeOnTheScreen();
});

test('before the workout, For you shows one read from Axel', async () => {
  await renderToday();

  expect(screen.getByText('Your first session, step by step')).toBeOnTheScreen();
  expect(screen.getByText(`Axel · ${minutes('first-session')} min`)).toBeOnTheScreen();
  // One card only.
  expect(screen.queryByText('Set up the bench the right way')).not.toBeOnTheScreen();
  expect(screen.queryByText('How heavy should I start?')).not.toBeOnTheScreen();
});

test('See all opens the For you page', async () => {
  await renderToday();

  await fireEvent.press(screen.getByText('See all'));
  expect(router.push).toHaveBeenCalledWith(forYouHref());
});

test("the For you card opens today's read", async () => {
  await renderToday();

  await fireEvent.press(screen.getByLabelText(/^Your first session, step by step/));
  expect(router.push).toHaveBeenCalledWith(readHref('first-session', 'today'));
});

test('a done step can be opened from its chip and undone', async () => {
  await renderToday();

  await fireEvent.press(screen.getByText('Breakfast · 28 g protein'));
  await fireEvent.press(screen.getByText('Breakfast logged'));
  await fireEvent.press(screen.getByText('Undo'));

  // It's past breakfast time, so it waits as a quiet line.
  expect(screen.getByText('Breakfast · log it later')).toBeOnTheScreen();
  expect(screen.getByText('2,070 / 2,200')).toBeOnTheScreen();

  await fireEvent.press(screen.getByText('Log it'));
  expect(screen.getByText('Breakfast logged')).toBeOnTheScreen();
});

test('another step can be opened instead', async () => {
  await renderToday();

  await fireEvent.press(screen.getByText('Wind-down stretch'));

  expect(screen.getByText('Begin stretch')).toBeOnTheScreen();
  expect(screen.queryByText('Start workout')).not.toBeOnTheScreen();
});

test('the workout can be looked over first, and started from there', async () => {
  await renderToday();

  await fireEvent.press(screen.getByText('Preview'));
  expect(screen.getByText('Workout · 45 min')).toBeOnTheScreen();
  expect(screen.getByText('Dumbbell bench press')).toBeOnTheScreen();
  expect(screen.getByText("You'll need dumbbells, a bench and a cable machine.")).toBeOnTheScreen();

  await fireEvent.press(screen.getAllByText('Start workout').at(-1)!);
  expect(screen.queryByText('Dumbbell bench press')).not.toBeOnTheScreen();
  // It starts once the sheet is out of the way.
  await wait(260);
  expect(screen.getByText('Push Day A done')).toBeOnTheScreen();
});

test('the stretch shows its moves', async () => {
  await renderToday();

  await fireEvent.press(screen.getByText('Wind-down stretch'));
  await fireEvent.press(screen.getByText('See 5 moves'));

  expect(screen.getByText("Child's pose")).toBeOnTheScreen();
  expect(screen.getByText('No equipment. The floor or your bed is fine.')).toBeOnTheScreen();
});

// Development builds open Today on other days from a long press on the avatar.
async function tryDay(name: string) {
  await renderToday();
  await fireEvent(screen.getByText('A'), 'longPress');
  await fireEvent.press(screen.getByText(name));
}

test('a tried day keeps its own numbers: logging dinner counts its protein', async () => {
  await tryDay('Back after 12 days');
  expect(screen.getByText('58 g')).toBeOnTheScreen();

  await fireEvent.press(screen.getByText('Snap your dinner'));
  await fireEvent.press(screen.getByText('Snap a photo'));

  expect(screen.getByText('20 g')).toBeOnTheScreen();
});

test('a meal whose time has passed waits as a quiet line', async () => {
  await tryDay('Breakfast slipped by');

  expect(screen.getByText('Breakfast · log it later')).toBeOnTheScreen();
  expect(screen.getByText('Start workout')).toBeOnTheScreen();
  await wait(700);
  expect(
    screen.getByText("Sage: Breakfast slipped by? All good. I'll catch you at dinner."),
  ).toBeOnTheScreen();
});

test('late at night, the stretch can be let go', async () => {
  await tryDay('Too tired to stretch');

  await fireEvent.press(screen.getByText('Not tonight'));
  await wait(1100);
  expect(screen.getByText('Stretch · skipped')).toBeOnTheScreen();
  // No points lost, and none earned.
  expect(screen.getByText('2,300 / 3,600')).toBeOnTheScreen();
});

test("yesterday's missed workout can be done today", async () => {
  await tryDay("Yesterday's workout didn't happen");
  expect(screen.queryByText('Start workout')).not.toBeOnTheScreen();

  await fireEvent.press(screen.getByText('Do it today'));
  expect(screen.queryByText('Do it today')).not.toBeOnTheScreen();
  expect(screen.getByText('Start workout')).toBeOnTheScreen();
  expect(screen.getByText('Rex: Push Day A is on for today.')).toBeOnTheScreen();
});

test('or moved, from Other options', async () => {
  await tryDay("Yesterday's workout didn't happen");

  await fireEvent.press(screen.getByText('Other options'));
  await fireEvent.press(screen.getByText('Move it to Thursday'));
  // It happens once the sheet is out of the way.
  await wait(260);
  expect(screen.queryByText('Do it today')).not.toBeOnTheScreen();
  expect(
    screen.getByText("Rex: Moved to Thursday. I'll remind you that morning."),
  ).toBeOnTheScreen();
});

test('a rest day has nothing to tick', async () => {
  await tryDay('Rest day');

  expect(
    screen.getByText('Nothing to tick today. Rest days count toward your streak.'),
  ).toBeOnTheScreen();
  expect(screen.getByText('Easy walk · optional')).toBeOnTheScreen();
  expect(screen.queryByText('Push Day A')).not.toBeOnTheScreen();
  expect(screen.getByText('5-week streak')).toBeOnTheScreen();
  // A rest day is Sage's turn.
  expect(screen.getByText('Protein, in plain numbers')).toBeOnTheScreen();
});

test('coming back after time away eases in', async () => {
  await tryDay('Back after 12 days');
  expect(screen.getByText('New streak · week 1')).toBeOnTheScreen();

  await fireEvent.press(screen.getByText('Ease back in'));
  expect(screen.getByText('Bench 30 lb · lighter to start')).toBeOnTheScreen();
  expect(screen.getByText("Today's workout · 35 min")).toBeOnTheScreen();
});

test('on a break, meals are optional until the plan is back on', async () => {
  await tryDay('On a break');

  expect(screen.getByText('Breakfast · optional')).toBeOnTheScreen();
  expect(screen.getByText('Streak on hold')).toBeOnTheScreen();
  expect(screen.queryByText('Push Day A')).not.toBeOnTheScreen();

  await fireEvent.press(screen.getByText('Resume now'));
  expect(screen.getByText('Snap breakfast')).toBeOnTheScreen();
  expect(screen.getByText('Push Day A')).toBeOnTheScreen();
  expect(screen.getByText('4-week streak')).toBeOnTheScreen();
});

test('straight after onboarding, Today opens on a first day', async () => {
  await renderToday({ first: true });

  // Building the plan already earned the first points.
  expect(screen.getByText('Newcomer')).toBeOnTheScreen();
  expect(screen.getByText('50 / 250')).toBeOnTheScreen();
  expect(screen.getByText('Plan built · +50')).toBeOnTheScreen();
  expect(screen.getByText('Your first workout · 25 min')).toBeOnTheScreen();
  expect(screen.getByText("We'll find your weights as you go")).toBeOnTheScreen();
  expect(screen.getByText('40 g')).toBeOnTheScreen();
  expect(screen.getByText('Week 1')).toBeOnTheScreen();
  expect(screen.getByText('0 of 3 workouts · first one tonight')).toBeOnTheScreen();
  expect(screen.getByText('Tomorrow')).toBeOnTheScreen();
  expect(screen.getByText('Rest day · next workout Wed')).toBeOnTheScreen();
  // One read before the first workout, and nothing else to browse yet.
  expect(screen.getByText('How heavy should I start?')).toBeOnTheScreen();
  expect(screen.queryByText('See all')).not.toBeOnTheScreen();

  await wait(700);
  expect(
    screen.getByText('Rex: Welcome to the crew, Arun! First up: a light workout tonight.'),
  ).toBeOnTheScreen();
});

test('the plan built in onboarding has no undo', async () => {
  await renderToday({ first: true });

  await fireEvent.press(screen.getByText('Plan built · +50'));
  await fireEvent.press(screen.getByText('Plan built'));
  expect(screen.getByText('Built with the crew · +50 XP')).toBeOnTheScreen();
  expect(screen.queryByText('Undo')).not.toBeOnTheScreen();
});

test('a first workout can move to the next workout day', async () => {
  await renderToday({ first: true });

  await fireEvent.press(screen.getByText('Not tonight? Move it to Wednesday'));
  expect(screen.queryByText('Start workout')).not.toBeOnTheScreen();
  expect(screen.getByText('0 of 3 workouts · first one Wednesday')).toBeOnTheScreen();
  expect(screen.getByText('Rex: No problem. Your first workout is Wednesday.')).toBeOnTheScreen();
  // With no training tonight, dinner is just dinner.
  expect(screen.getByText('Snap a photo to log it')).toBeOnTheScreen();
});

test('deleting a meal in Food updates the tile', async () => {
  function DeleteLunch() {
    const log = useFoodLog();
    return (
      <Pressable onPress={async () => log.remove((await log.add(lunch)).id, 'Lunch')}>
        <Text>log and delete lunch</Text>
      </Pressable>
    );
  }
  await renderToday({}, { overrides: { targets: { protein: 140 } } }, <DeleteLunch />);
  expect(await screen.findByText('140 g')).toBeOnTheScreen();
  await fireEvent.press(screen.getByText('log and delete lunch'));
  await wait(10);
  expect(await screen.findByText('140 g')).toBeOnTheScreen();
});

test('the tile moves to the new day just after midnight', async () => {
  jest.setSystemTime(new Date(2026, 8, 28, 23, 59, 30));
  const nextDay = mealOn('Breakfast', [quickItem('Eggs', 300, 25)], { day: '2026-09-29' });
  await renderToday({}, { overrides: { targets: { protein: 140 } }, seed: [lunch, nextDay] });
  expect(await screen.findByText('100 g')).toBeOnTheScreen();
  // A couple of seconds past midnight: before the minute ticks over on Today's own clock.
  await wait(32_000);
  expect(await screen.findByText('115 g')).toBeOnTheScreen();
});

test("before the log is read the tile shows a dash, not the whole target", async () => {
  const base = await foodDb({ overrides: { targets: { protein: 140 } }, seed: [lunch] });
  const { db, open } = slowReads(base, 'log_entry');
  await renderToday({}, { db });
  expect(screen.getByText('–')).toBeOnTheScreen();
  expect(screen.queryByText('140 g')).toBeNull();
  await act(async () => open());
  expect(await screen.findByText('100 g')).toBeOnTheScreen();
});

test('coming back to Today after a failed read tries again', async () => {
  const base = await foodDb({ overrides: { targets: { protein: 140 } }, seed: [lunch] });
  const { db, recover } = readsFailUntilRecovered(base, 'log_entry');
  function Tabs() {
    const [focused, setFocused] = useState(true);
    return (
      <ForYouProvider>
        <TodayScreen focused={focused} />
        <Pressable onPress={() => setFocused(!focused)}>
          <Text>switch tab</Text>
        </Pressable>
      </ForYouProvider>
    );
  }
  await renderFood(<Tabs />, { db });
  expect(await screen.findByLabelText("Protein left today isn't available")).toBeOnTheScreen();
  recover();
  await fireEvent.press(screen.getByText('switch tab'));
  await fireEvent.press(screen.getByText('switch tab'));
  expect(await screen.findByText('100 g')).toBeOnTheScreen();
});

test('tapping the avatar opens Account', async () => {
  await renderToday();
  await fireEvent.press(screen.getByRole('button', { name: 'Account' }));
  expect(router.push).toHaveBeenCalledWith('/today/account');
});

describe('the real day, from the plan', () => {
  const ex = (exerciseId: string) => ({ exerciseId, sets: 3, repsMin: 8, repsMax: 12, restSeconds: 90 });
  const PLAN = {
    programId: 'full-body-starter',
    name: 'Full Body Starter',
    contentVersion: 1,
    reasons: [],
    workouts: [
      { name: 'Full body A', short: 'A', exercises: [ex('dumbbell-box-squat'), ex('dumbbell-bench-press')] },
      { name: 'Full body B', short: 'B', exercises: [ex('leg-press'), ex('close-grip-pulldown'), ex('incline-dumbbell-press')] },
    ],
  };

  let store: WorkoutsStore;
  function Probe() {
    const workouts = useWorkouts();
    useEffect(() => {
      store = workouts;
    });
    return null;
  }

  /** A member on Mon/Wed/Fri (or `days`) who did Full body A last Friday; `doneToday` adds B today. */
  async function renderReal({ doneToday = false, live = false, days = [1, 3, 5], plan: withPlan = true } = {}) {
    const db = await foodDb();
    if (!withPlan) {
      await renderFood(
        <OnboardingFinishedProvider>
          <WorkoutsProvider>
            <ForYouProvider>
              <TodayScreen />
            </ForYouProvider>
          </WorkoutsProvider>
        </OnboardingFinishedProvider>,
        { db },
      );
      return db;
    }
    await saveAnswers(db, { ...DEFAULT_ANSWERS, place: 'Gym', aboutDone: true, age: 30, days });
    await setJson(db, FINISHED_KEY, true);
    await startPlan(db, PLAN);
    await db.runAsync("UPDATE user_program SET started_at = '2026-09-01T00:00:00.000Z'");
    const plan = (await getActivePlan(db))!;
    const finish = async (workout: number, start: Date) => {
      const session = { ...emptySession(start), name: plan.workouts[workout].name, userWorkoutId: plan.workouts[workout].id, userProgramId: plan.id };
      await startLiveSession(db, session);
      await finishSession(db, session.id, '', new Date(start.getTime() + 45 * 60_000).toISOString());
    };
    await finish(0, new Date(2026, 8, 25, 18));
    if (doneToday) await finish(1, new Date(2026, 8, 28, 16, 30));
    if (live) await startLiveSession(db, { ...emptySession(new Date(2026, 8, 28, 17, 30)), name: 'Full body B', userWorkoutId: plan.workouts[1].id, userProgramId: plan.id });
    await renderFood(
      <OnboardingFinishedProvider>
        <WorkoutsProvider>
          <ForYouProvider>
            <TodayScreen />
            <Probe />
          </ForYouProvider>
        </WorkoutsProvider>
      </OnboardingFinishedProvider>,
      { db },
    );
    return db;
  }

  test('a workout finished on a rest day shows on Today', async () => {
    await renderReal({ days: [2, 4, 6] });
    expect((await screen.findAllByText(/Rest day/)).length).toBeGreaterThan(0);
    await act(async () => {
      await store.startSession({ workoutId: store.plan!.workouts[1].id });
    });
    await act(() => store.finishSession({ notes: '', updateWorkout: false }));
    expect(await screen.findByText('Workout · 30 min')).toBeOnTheScreen();
    expect(screen.getByText('1 of 3 workouts this week')).toBeOnTheScreen();
  });

  test('today’s workout deleted elsewhere: Today moves to the next and starts it', async () => {
    const db = await renderReal();
    expect(await screen.findByText('Full body B')).toBeOnTheScreen();
    await act(() => store.deleteWorkout(store.plan!.workouts[1].id));
    expect(await screen.findByText('Full body A')).toBeOnTheScreen();
    await fireEvent.press(screen.getAllByText('Start workout')[0]);
    expect((await getLiveSession(db))!.name).toBe('Full body A');
  });

  test('points from ticked steps stay when a workout starts', async () => {
    await renderReal();
    await screen.findByText('Full body B');
    expect(screen.getByText(/^250 \//)).toBeOnTheScreen();
    await fireEvent.press(screen.getByLabelText('Log breakfast'));
    expect(await screen.findByText(/^260 \//)).toBeOnTheScreen();
    await fireEvent.press(screen.getAllByText('Start workout')[0]);
    await act(async () => {});
    expect(screen.getByText(/^260 \//)).toBeOnTheScreen();
  });

  test('with no plan yet, Today shows nothing from the sample day', async () => {
    await renderReal({ plan: false });
    expect(await screen.findByText('Good evening')).toBeOnTheScreen();
    expect(screen.queryByText(/Arun/)).toBeNull();
    expect(screen.queryByText(/Push Day A/)).toBeNull();
    expect(screen.queryByText('2,080')).toBeNull();
  });

  test('a finished workout can’t be undone from Today', async () => {
    await renderReal({ doneToday: true });
    await fireEvent.press(await screen.findByText('Workout · 30 min'));
    await fireEvent.press(await screen.findByText('Full body B done'));
    expect(screen.queryByText('Undo')).toBeNull();
  });

  test('an empty workout finished on a training day counts on Today’s week', async () => {
    await renderReal();
    expect(await screen.findByText('0 of 3 workouts this week')).toBeOnTheScreen();
    await act(async () => {
      await store.startSession('empty');
    });
    await act(() => store.updateLive((was) => ({ ...was, exercises: [{ exerciseId: 'leg-press', restSeconds: 90, repsMin: 8, repsMax: 12, sets: [{ id: 'x', kind: 'normal', weightKg: 50, enteredUnit: 'kg', reps: 10, durationSeconds: null, doneAt: new Date().toISOString() }] }] })));
    await act(() => store.finishSession({ notes: '', updateWorkout: false }));
    expect(await screen.findByText('1 of 3 workouts this week')).toBeOnTheScreen();
  });

  test('Today shows the next workout, and Start workout opens it', async () => {
    const db = await renderReal();
    expect(await screen.findByText('Full body B')).toBeOnTheScreen();
    expect(screen.getByText('3 exercises · Full Body Starter')).toBeOnTheScreen();
    expect(screen.queryByText(/Push Day A/)).toBeNull();
    await fireEvent.press(screen.getAllByText('Start workout')[0]);
    expect(router.push).toHaveBeenCalledWith('/workout');
    expect((await getLiveSession(db))!.name).toBe('Full body B');
  });

  test('a workout finished today shows as done', async () => {
    await renderReal({ doneToday: true });
    // Done, it folds into its section's summary line, and the week counts it.
    expect(await screen.findByText('Workout · 30 min')).toBeOnTheScreen();
    expect(screen.getByText('1 of 3 workouts this week')).toBeOnTheScreen();
    expect(screen.queryByText('Start workout')).toBeNull();
  });

  test('with a workout running, the card resumes it', async () => {
    await renderReal({ live: true });
    await fireEvent.press((await screen.findAllByText('Resume'))[0]);
    expect(router.push).toHaveBeenCalledWith('/workout');
  });
});
