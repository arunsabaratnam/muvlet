export type MoveId =
  | 'bicep-curl'
  | 'bodyweight-squat'
  | 'forearm-plank'
  | 'dumbbell-bench-press'
  | 'seated-shoulder-press'
  | 'incline-push-up'
  | 'lateral-raise'
  | 'triceps-rope-pushdown';
export type Support = 'coaching' | 'counts' | 'guide';
export type Kind = 'push' | 'pull' | 'legs' | 'core' | 'stretch';
export type FigureJoint =
  | 'head'
  | 'neck'
  | 'shoulderL'
  | 'shoulderR'
  | 'elbowL'
  | 'elbowR'
  | 'wristL'
  | 'wristR'
  | 'hipL'
  | 'hipR'
  | 'kneeL'
  | 'kneeR'
  | 'ankleL'
  | 'ankleR'
  | 'toeL'
  | 'toeR';
/** Joint positions in a 0–1 box, y down. `load` draws a dumbbell at each wrist present. */
export type Pose = {
  joints: Partial<Record<FigureJoint, [number, number]>>;
  load?: 'dumbbell';
  prop?: 'bench' | 'cable' | 'floor' | 'table';
};
export type CueId = string;
export type Cue = {
  id: CueId;
  text: string;
  detail: string;
  /** What Axel saw when it came up, e.g. 'Elbow drifted forward' (Paused, the summary). */
  seen: string;
  /** Said when it never came up, e.g. 'Elbow stayed by your side'. */
  clean: string;
  safety?: boolean;
  /** Ringed on the live outline; stored for the left side and mirrored for the right. */
  joint?: FigureJoint;
};
export type Goal = { type: 'reps'; reps: number } | { type: 'hold'; seconds: number };
export type MoveProfile = {
  id: MoveId;
  name: string;
  kind: Kind;
  equipment: string;
  support: Support;
  /** Required when support !== 'guide'. */
  tracker?: 'curl' | 'squat' | 'plank';
  view: 'side' | 'front';
  /** e.g. 'Which arm is closer to the phone?' */
  sideQuestion?: string;
  /** ['Left arm', 'Right arm'] */
  sideLabels?: [string, string];
  goal: Goal;
  goalStep: number;
  goalMin: number;
  goalMax: number;
  /** Onboarding BodyArea label, e.g. 'Elbows'. */
  area?: string;
  /** Shown when area is in answers.limits. */
  caution?: string;
  placement: {
    title: string;
    dont: { label: string; pose: Pose };
    do: { label: string; pose: Pose };
  };
  keyPoses: [Pose, Pose, Pose];
  keyCaptions: [string, string, string];
  /** Demo timing, also the tempo bar. */
  tempo: { label: string; seconds: number }[];
  /** watchFor = cues without safety. */
  cues: Cue[];
  /** Range bar ends, top then bottom: ['Top', 'Long'], plank ['High', 'Low']. */
  rangeLabels: [string, string];
  /** The Good card after clean reps. */
  goodLine: string;
  /** Required when support === 'guide'. */
  guide?: { why: string; setUp: string[]; feel: string; check: string[] };
};
