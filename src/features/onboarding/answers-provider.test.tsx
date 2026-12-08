import { fireEvent, render, screen } from '@testing-library/react-native';
import { Pressable, Text } from 'react-native';

import { AnswersProvider, DEFAULT_ANSWERS, useAnswers, type Answers } from './answers';

function PickGoal() {
  const { answers, update } = useAnswers();
  return (
    <Pressable onPress={() => update({ goal: 'Lose some fat' })}>
      <Text>{answers.goal ?? 'no goal'}</Text>
    </Pressable>
  );
}

function PickTwo() {
  const { answers, update } = useAnswers();
  return (
    <Pressable
      onPress={() => {
        update({ goal: 'Get stronger' });
        update({ minutes: 30 });
      }}>
      <Text>{`${answers.goal ?? 'no goal'} ${answers.minutes}`}</Text>
    </Pressable>
  );
}

test('two changes in a row both stick, and the last save has both', async () => {
  const saved: Answers[] = [];
  await render(
    <AnswersProvider onSave={(answers) => saved.push(answers)}>
      <PickTwo />
    </AnswersProvider>,
  );
  await fireEvent.press(screen.getByText('no goal 45'));
  expect(screen.getByText('Get stronger 30')).toBeOnTheScreen();
  expect(saved.at(-1)).toMatchObject({ goal: 'Get stronger', minutes: 30 });
});

test('each change is handed to onSave with the full answers', async () => {
  const saved: Answers[] = [];
  await render(
    <AnswersProvider onSave={(answers) => saved.push(answers)}>
      <PickGoal />
    </AnswersProvider>,
  );
  await fireEvent.press(screen.getByText('no goal'));
  expect(screen.getByText('Lose some fat')).toBeOnTheScreen();
  expect(saved).toHaveLength(1);
  expect(saved[0].goal).toBe('Lose some fat');
  expect(saved[0].minutes).toBe(45);
});

test('onboarding reopens with the answers already saved', async () => {
  await render(
    <AnswersProvider initial={{ ...DEFAULT_ANSWERS, goal: 'Lose some fat' }}>
      <PickGoal />
    </AnswersProvider>,
  );
  expect(screen.getByText('Lose some fat')).toBeOnTheScreen();
});

test("a save that fails is caught, so it doesn't escape as an unhandled error", async () => {
  // Each failed save is a promise whose catch we can see being attached.
  const caught: jest.SpyInstance[] = [];
  const failingSave = () => {
    const failure = Promise.reject(new Error('disk I/O error'));
    caught.push(jest.spyOn(failure, 'catch'));
    return failure;
  };
  await render(
    <AnswersProvider onSave={failingSave}>
      <PickGoal />
    </AnswersProvider>,
  );
  await fireEvent.press(screen.getByText('no goal'));
  expect(caught.length).toBeGreaterThan(0);
  for (const spy of caught) expect(spy).toHaveBeenCalled();
});
