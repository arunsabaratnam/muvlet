import { MOCK_STEPS, previewOf } from '@/features/today/day';

import type { Cue, MoveProfile, Pose } from './types';

type XY = [number, number];

/** Standing front-on, arms hanging or held out. Wrists default to hanging by the hips. */
function front(opts: { wrist?: [XY, XY]; elbow?: [XY, XY]; hipY?: number; kneeX?: number; load?: boolean } = {}): Pose {
  const { wrist = [[0.36, 0.55], [0.64, 0.55]], elbow = [[0.34, 0.38], [0.66, 0.38]], load } = opts;
  const hipY = opts.hipY ?? 0.52;
  const kneeX = opts.kneeX ?? 0.43;
  const drop = hipY - 0.52;
  return {
    joints: {
      head: [0.5, 0.1 + drop],
      neck: [0.5, 0.18 + drop],
      shoulderL: [0.38, 0.2 + drop],
      shoulderR: [0.62, 0.2 + drop],
      elbowL: elbow[0],
      elbowR: elbow[1],
      wristL: wrist[0],
      wristR: wrist[1],
      hipL: [0.44, hipY],
      hipR: [0.56, hipY],
      kneeL: [kneeX, drop ? 0.78 : 0.74],
      kneeR: [1 - kneeX, drop ? 0.78 : 0.74],
      ankleL: [0.42, 0.93],
      ankleR: [0.58, 0.93],
      toeL: [0.38, 0.95],
      toeR: [0.62, 0.95],
    },
    load: load ? 'dumbbell' : undefined,
  };
}

/** Standing side-on, facing right. The far arm sits just behind the near one. */
function side(elbow: XY, wrist: XY, load = false, prop?: Pose['prop']): Pose {
  const behind = (p: XY): XY => [p[0] - 0.03, p[1]];
  return {
    joints: {
      head: [0.5, 0.1],
      neck: [0.5, 0.18],
      shoulderL: [0.5, 0.22],
      shoulderR: [0.48, 0.22],
      elbowL: elbow,
      elbowR: behind(elbow),
      wristL: wrist,
      wristR: behind(wrist),
      hipL: [0.5, 0.55],
      hipR: [0.48, 0.55],
      kneeL: [0.51, 0.75],
      kneeR: [0.49, 0.75],
      ankleL: [0.5, 0.93],
      ankleR: [0.48, 0.93],
      toeL: [0.58, 0.95],
      toeR: [0.56, 0.95],
    },
    load: load ? 'dumbbell' : undefined,
    prop,
  };
}

/** Forearm plank side-on, facing left, forearms on the floor. */
function plank(hipY: number, prop?: Pose['prop']): Pose {
  return {
    joints: {
      head: [0.14, 0.5],
      neck: [0.2, 0.55],
      shoulderL: [0.25, 0.58],
      shoulderR: [0.27, 0.58],
      elbowL: [0.25, 0.78],
      elbowR: [0.27, 0.78],
      wristL: [0.37, 0.78],
      wristR: [0.39, 0.78],
      hipL: [0.57, hipY],
      hipR: [0.59, hipY],
      kneeL: [0.74, 0.72],
      kneeR: [0.76, 0.72],
      ankleL: [0.9, 0.78],
      ankleR: [0.92, 0.78],
      toeL: [0.93, 0.82],
      toeR: [0.95, 0.82],
    },
    prop,
  };
}

/** The plank as a phone up on a table sees it: small, low in the box and foreshortened. */
function plankFromAbove(): Pose {
  const base = plank(0.67);
  const joints: Pose['joints'] = {};
  for (const [name, [x, y]] of Object.entries(base.joints) as [keyof Pose['joints'], [number, number]][]) {
    joints[name] = [0.3 + x * 0.4, 0.74 + (y - 0.5) * 0.3];
  }
  return { joints, prop: 'table' };
}

/** Lying on a bench side-on, head to the left, pressing dumbbells up from the chest. */
function lying(elbow: XY, wrist: XY): Pose {
  return {
    joints: {
      head: [0.14, 0.52],
      neck: [0.2, 0.55],
      shoulderL: [0.28, 0.55],
      shoulderR: [0.3, 0.55],
      elbowL: elbow,
      elbowR: [elbow[0] + 0.02, elbow[1]],
      wristL: wrist,
      wristR: [wrist[0] + 0.02, wrist[1]],
      hipL: [0.6, 0.57],
      hipR: [0.62, 0.57],
      kneeL: [0.74, 0.68],
      kneeR: [0.76, 0.68],
      ankleL: [0.76, 0.88],
      ankleR: [0.78, 0.88],
      toeL: [0.84, 0.9],
      toeR: [0.86, 0.9],
    },
    load: 'dumbbell',
    prop: 'bench',
  };
}

/** Sitting side-on, facing right, back against a bench. */
function seated(elbow: XY, wrist: XY): Pose {
  return {
    joints: {
      head: [0.42, 0.14],
      neck: [0.42, 0.22],
      shoulderL: [0.42, 0.26],
      shoulderR: [0.4, 0.26],
      elbowL: elbow,
      elbowR: [elbow[0] - 0.02, elbow[1]],
      wristL: wrist,
      wristR: [wrist[0] - 0.02, wrist[1]],
      hipL: [0.42, 0.6],
      hipR: [0.4, 0.6],
      kneeL: [0.66, 0.62],
      kneeR: [0.64, 0.62],
      ankleL: [0.66, 0.88],
      ankleR: [0.64, 0.88],
      toeL: [0.74, 0.9],
      toeR: [0.72, 0.9],
    },
    load: 'dumbbell',
    prop: 'bench',
  };
}

/** Push-up with hands on a bench, facing right. */
function incline(chestLow: boolean): Pose {
  const d = chestLow ? 0.08 : 0;
  return {
    joints: {
      head: [0.76 + d, 0.24 + d],
      neck: [0.7 + d, 0.3 + d],
      shoulderL: [0.66 + d, 0.34 + d],
      shoulderR: [0.64 + d, 0.34 + d],
      elbowL: [chestLow ? 0.62 : 0.68, 0.5],
      elbowR: [chestLow ? 0.6 : 0.66, 0.5],
      wristL: [0.72, 0.62],
      wristR: [0.7, 0.62],
      hipL: [0.42, 0.55],
      hipR: [0.4, 0.55],
      kneeL: [0.28, 0.72],
      kneeR: [0.26, 0.72],
      ankleL: [0.14, 0.88],
      ankleR: [0.12, 0.88],
      toeL: [0.12, 0.92],
      toeR: [0.1, 0.92],
    },
    prop: 'bench',
  };
}

const lateral = (angle: 'down' | 'mid' | 'top'): Pose => {
  const arms: Record<typeof angle, { elbow: [XY, XY]; wrist: [XY, XY] }> = {
    down: { elbow: [[0.35, 0.38], [0.65, 0.38]], wrist: [[0.36, 0.55], [0.64, 0.55]] },
    mid: { elbow: [[0.28, 0.3], [0.72, 0.3]], wrist: [[0.2, 0.4], [0.8, 0.4]] },
    top: { elbow: [[0.26, 0.2], [0.74, 0.2]], wrist: [[0.14, 0.2], [0.86, 0.2]] },
  };
  return front({ ...arms[angle], load: true });
};

const cue = (
  id: string,
  text: string,
  detail: string,
  [seen, clean]: [string, string],
  extra: Pick<Cue, 'safety' | 'joint'> = {},
): Cue => ({
  id,
  text,
  detail,
  seen,
  clean,
  ...extra,
});

export const MOVES: MoveProfile[] = [
  {
    id: 'bicep-curl',
    name: 'Bicep curl',
    kind: 'pull',
    equipment: 'Dumbbell',
    support: 'coaching',
    tracker: 'curl',
    view: 'side',
    sideQuestion: 'Which arm is closer to the phone?',
    sideLabels: ['Left arm', 'Right arm'],
    goal: { type: 'reps', reps: 10 },
    goalStep: 1,
    goalMin: 1,
    goalMax: 30,
    area: 'Elbows',
    caution: 'Pick a light weight and stop just short of locking out.',
    placement: {
      title: 'Waist height, about 2 m away',
      dont: { label: 'Facing it', pose: front({ load: true }) },
      do: { label: 'Side on', pose: side([0.5, 0.42], [0.52, 0.6], true) },
    },
    keyPoses: [
      side([0.5, 0.42], [0.52, 0.6], true),
      side([0.5, 0.42], [0.62, 0.26], true),
      side([0.5, 0.42], [0.6, 0.5], true),
    ],
    keyCaptions: ['Arm long, elbow at your side', 'Curl up. Only your forearm moves', 'Lower for two slow counts'],
    tempo: [
      { label: 'Up', seconds: 1 },
      { label: 'Hold', seconds: 0.5 },
      { label: 'Down', seconds: 2 },
    ],
    cues: [
      cue('elbow-drift', 'Keep your elbow by your side', 'Let your forearm do the work.', ['Elbow drifted forward', 'Elbow stayed by your side'], { joint: 'elbowL' }),
      cue('torso-swing', 'Keep your torso still', 'No swinging to lift it.', ['Torso swung', 'Torso stayed still']),
      cue('too-fast', 'Slow on the way down', 'Two counts to lower.', ['Lowered too fast', 'Lowered slowly']),
    ],
    rangeLabels: ['Top', 'Long'],
    goodLine: 'Your elbow stayed put',
  },
  {
    id: 'bodyweight-squat',
    name: 'Bodyweight squat',
    kind: 'legs',
    equipment: 'Bodyweight',
    support: 'coaching',
    tracker: 'squat',
    view: 'front',
    goal: { type: 'reps', reps: 12 },
    goalStep: 1,
    goalMin: 1,
    goalMax: 30,
    area: 'Knees',
    caution: 'Go only as low as feels easy on your knees.',
    placement: {
      title: 'Hip height, about 2–3 m away',
      dont: { label: 'Side on', pose: side([0.5, 0.4], [0.52, 0.56]) },
      do: { label: 'Facing it', pose: front() },
    },
    keyPoses: [
      front(),
      front({ hipY: 0.68, kneeX: 0.34, elbow: [[0.36, 0.5], [0.64, 0.5]], wrist: [[0.42, 0.46], [0.58, 0.46]] }),
      front(),
    ],
    keyCaptions: ['Feet shoulder-width, standing tall', 'Hips back and down, knees over toes', 'Press through your heels to stand'],
    tempo: [
      { label: 'Down', seconds: 2 },
      { label: 'Hold', seconds: 0.5 },
      { label: 'Up', seconds: 1 },
    ],
    cues: [
      cue('knees-in', 'Push your knees out', 'Line them up over your toes.', ['Knees came in', 'Knees stayed out'], { safety: true, joint: 'kneeL' }),
      cue('stand-tall', 'Stand all the way up', 'Finish each rep tall.', ['Stopped short of standing', 'Stood all the way up']),
    ],
    rangeLabels: ['Down', 'Up'],
    goodLine: 'Knees out, nice and tall',
  },
  {
    id: 'forearm-plank',
    name: 'Forearm plank',
    kind: 'core',
    equipment: 'Bodyweight',
    support: 'coaching',
    tracker: 'plank',
    view: 'side',
    sideQuestion: 'Which side is closer to the phone?',
    sideLabels: ['Left side', 'Right side'],
    goal: { type: 'hold', seconds: 60 },
    goalStep: 15,
    goalMin: 15,
    goalMax: 180,
    area: 'Lower back',
    caution: 'Drop to your knees if your lower back aches.',
    placement: {
      title: 'Floor level, about 2 m away',
      dont: { label: 'Up on a table', pose: plankFromAbove() },
      do: { label: 'Low, leaning on a shoe', pose: plank(0.67, 'floor') },
    },
    keyPoses: [plank(0.64, 'floor'), plank(0.67, 'floor'), plank(0.67, 'floor')],
    keyCaptions: ['Forearms down, elbows under shoulders', 'Hips level, one straight line', 'Breathe and hold it steady'],
    tempo: [
      { label: 'Set', seconds: 2 },
      { label: 'Hold', seconds: 4 },
      { label: 'Breathe', seconds: 2 },
    ],
    cues: [
      cue('hips-sag', 'Lift your hips a little', 'Squeeze your belly in.', ['Hips sagged', 'Hips stayed level'], { safety: true, joint: 'hipL' }),
      cue('hips-high', 'Lower your hips to a straight line', 'Head to heels, one line.', ['Hips went high', 'Hips never piked up']),
    ],
    rangeLabels: ['High', 'Low'],
    goodLine: 'Hips level. Hold it there',
  },
  {
    id: 'dumbbell-bench-press',
    name: 'Dumbbell bench press',
    kind: 'push',
    equipment: 'Dumbbells, bench',
    support: 'guide',
    view: 'side',
    goal: { type: 'reps', reps: 8 },
    goalStep: 1,
    goalMin: 1,
    goalMax: 30,
    area: 'Shoulders',
    caution: 'Use a weight you can control, and stop if your shoulders pinch.',
    placement: {
      title: 'Beside the bench, about 2 m away',
      dont: { label: 'Behind your head', pose: lying([0.3, 0.4], [0.3, 0.22]) },
      do: { label: 'Beside the bench', pose: lying([0.3, 0.4], [0.3, 0.22]) },
    },
    keyPoses: [lying([0.3, 0.4], [0.3, 0.22]), lying([0.4, 0.55], [0.3, 0.45]), lying([0.3, 0.4], [0.3, 0.22])],
    keyCaptions: ['Dumbbells over your chest', 'Lower until your elbows are level', 'Press back up'],
    tempo: [
      { label: 'Down', seconds: 2 },
      { label: 'Pause', seconds: 0.5 },
      { label: 'Up', seconds: 1 },
    ],
    cues: [],
    rangeLabels: ['Top', 'Low'],
    goodLine: 'Steady and even',
    guide: {
      why: "The camera can't follow this move yet: the bench hides too much of you. Axel talks you through it instead.",
      setUp: ['Lie back with your feet flat on the floor', 'Dumbbells over your chest, wrists straight', 'Shoulder blades pulled back and down'],
      feel: 'Your chest and the fronts of your shoulders.',
      check: ['Elbows at about 45° from your sides', 'Lower slowly, press up without locking out'],
    },
  },
  {
    id: 'seated-shoulder-press',
    name: 'Seated shoulder press',
    kind: 'push',
    equipment: 'Dumbbells, bench',
    support: 'guide',
    view: 'front',
    goal: { type: 'reps', reps: 10 },
    goalStep: 1,
    goalMin: 1,
    goalMax: 30,
    area: 'Shoulders',
    caution: 'Stop if your shoulders pinch on the way up.',
    placement: {
      title: 'In front of the bench, about 2 m away',
      dont: { label: 'Too close', pose: seated([0.46, 0.2], [0.46, 0.06]) },
      do: { label: 'Facing it', pose: seated([0.46, 0.2], [0.46, 0.06]) },
    },
    keyPoses: [seated([0.5, 0.4], [0.48, 0.24]), seated([0.46, 0.2], [0.46, 0.06]), seated([0.5, 0.4], [0.48, 0.24])],
    keyCaptions: ['Dumbbells at shoulder height', 'Press straight up', 'Lower back to your shoulders'],
    tempo: [
      { label: 'Up', seconds: 1 },
      { label: 'Pause', seconds: 0.5 },
      { label: 'Down', seconds: 2 },
    ],
    cues: [],
    rangeLabels: ['Top', 'Low'],
    goodLine: 'Smooth and straight up',
    guide: {
      why: "The camera can't follow this move yet: the dumbbells and bench get in the way. Axel talks you through it instead.",
      setUp: ['Sit tall with your back against the bench', 'Dumbbells at shoulder height, palms forward', 'Feet flat on the floor'],
      feel: 'Your shoulders and the backs of your arms.',
      check: ['Ribs down, no arching your back', 'Press straight up, then lower slowly'],
    },
  },
  {
    id: 'incline-push-up',
    name: 'Incline push-up',
    kind: 'push',
    equipment: 'Bench',
    support: 'guide',
    view: 'side',
    goal: { type: 'reps', reps: 12 },
    goalStep: 1,
    goalMin: 1,
    goalMax: 30,
    area: 'Wrists',
    caution: 'Make a fist and push on your knuckles if your wrists hurt.',
    placement: {
      title: 'Floor level, about 2 m away',
      dont: { label: 'Facing it', pose: incline(false) },
      do: { label: 'Side on', pose: incline(false) },
    },
    keyPoses: [incline(false), incline(true), incline(false)],
    keyCaptions: ['Hands on the bench, body in a line', 'Lower your chest toward the bench', 'Push back up'],
    tempo: [
      { label: 'Down', seconds: 2 },
      { label: 'Pause', seconds: 0.5 },
      { label: 'Up', seconds: 1 },
    ],
    cues: [],
    rangeLabels: ['Top', 'Low'],
    goodLine: 'One straight line',
    guide: {
      why: "The camera can't follow this move yet: your arms and the bench overlap too much. Axel talks you through it instead.",
      setUp: ['Hands on the bench, a little wider than your shoulders', 'Feet back until your body is one straight line', 'Belly gently tight'],
      feel: 'Your chest and the fronts of your arms.',
      check: ['Hips don\'t sag or pike up', 'Chest nearly touches the bench'],
    },
  },
  {
    id: 'lateral-raise',
    name: 'Lateral raise',
    kind: 'push',
    equipment: 'Dumbbells',
    support: 'guide',
    view: 'front',
    goal: { type: 'reps', reps: 12 },
    goalStep: 1,
    goalMin: 1,
    goalMax: 30,
    area: 'Shoulders',
    caution: 'Go light and stop at shoulder height.',
    placement: {
      title: 'Waist height, about 2 m away',
      dont: { label: 'Side on', pose: side([0.5, 0.4], [0.52, 0.56], true) },
      do: { label: 'Facing it', pose: lateral('down') },
    },
    keyPoses: [lateral('down'), lateral('mid'), lateral('top')],
    keyCaptions: ['Dumbbells by your sides', 'Lift out to the sides', 'Stop at shoulder height'],
    tempo: [
      { label: 'Up', seconds: 1 },
      { label: 'Hold', seconds: 0.5 },
      { label: 'Down', seconds: 2 },
    ],
    cues: [],
    rangeLabels: ['Top', 'Low'],
    goodLine: 'Even on both sides',
    guide: {
      why: "The camera can't follow this move yet: the weights are too small to track. Axel talks you through it instead.",
      setUp: ['Feet hip-width, a soft bend in your knees', 'A light dumbbell in each hand at your sides', 'Elbows slightly bent'],
      feel: 'The tops of your shoulders, not your neck.',
      check: ['Lift to shoulder height, no higher', 'Lower slowly, no swinging'],
    },
  },
  {
    id: 'triceps-rope-pushdown',
    name: 'Triceps rope pushdown',
    kind: 'push',
    equipment: 'Cable machine',
    support: 'guide',
    view: 'side',
    goal: { type: 'reps', reps: 12 },
    goalStep: 1,
    goalMin: 1,
    goalMax: 30,
    area: 'Elbows',
    caution: 'Use a weight that lets your elbows stay still.',
    placement: {
      title: 'Beside the machine, about 2 m away',
      dont: { label: 'Facing it', pose: front() },
      do: { label: 'Side on', pose: side([0.5, 0.4], [0.6, 0.4], false, 'cable') },
    },
    keyPoses: [
      side([0.5, 0.4], [0.6, 0.4], false, 'cable'),
      side([0.5, 0.4], [0.54, 0.62], false, 'cable'),
      side([0.5, 0.4], [0.6, 0.4], false, 'cable'),
    ],
    keyCaptions: ['Elbows at your sides, hands up', 'Press down until your arms are straight', 'Let your hands rise slowly'],
    tempo: [
      { label: 'Down', seconds: 1 },
      { label: 'Pause', seconds: 0.5 },
      { label: 'Up', seconds: 2 },
    ],
    cues: [],
    rangeLabels: ['Down', 'Up'],
    goodLine: 'Elbows stayed put',
    guide: {
      why: "The camera can't follow this move yet: the machine hides too much of you. Axel talks you through it instead.",
      setUp: ['Rope on the high pulley', 'Elbows tucked in at your sides', 'Feet hip-width, a slight forward lean'],
      feel: 'The backs of your upper arms, not your shoulders.',
      check: ['Upper arms stay still at your sides', 'Pause with your arms straight'],
    },
  },
];

export function moveById(id: string): MoveProfile | undefined {
  return MOVES.find((move) => move.id === id);
}

/** Today's workout moves with their plan detail, from previewOf(the workout step in MOCK_STEPS). */
export function todaysMoves(): { move: MoveProfile; detail: string }[] {
  const step = MOCK_STEPS.find((s) => s.id === 'workout');
  const items = (step && previewOf(step)?.items) ?? [];
  return items.flatMap(({ name, detail }) => {
    const move = MOVES.find((m) => m.name === name);
    return move ? [{ move, detail }] : [];
  });
}
