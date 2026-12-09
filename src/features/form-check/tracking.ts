/** Detector-independent rules. Coordinates: upright, unmirrored, top-left origin. */
import type { CueId } from './moves/types';
import type { RepRecord } from './store';

export type Exercise = 'squat' | 'curl' | 'plank';
export type Side = 'left' | 'right';
export type Joint = `${Side}${'Shoulder' | 'Elbow' | 'Wrist' | 'Hip' | 'Knee' | 'Ankle'}`;
export type Point = { x: number; y: number; confidence: number };
export type PoseFrame = {
  timestamp: number;
  aspectRatio: number;
  people: number;
  joints: Partial<Record<Joint, Point>>;
};
export type TrackingState = {
  reps: number;
  holdMs: number;
  phase: 'ready' | 'extended' | 'contracted';
  candidate?: string;
  candidateAt: number;
  lastTimestamp?: number;
  baseline?: number;
  calibration: number[];
  visible: boolean;
  /** The one cue to show this frame; undefined means nothing to say. */
  cueId?: CueId;
  /** 0–1 how far through the movement this frame is (plank: 0.5 = hips in line). */
  range: number;
  /** Highest range since the current rep began. */
  repPeak: number;
  /** Cue ids seen since the current rep began. */
  repCues: CueId[];
  /** Set on the frame a rep completes, cleared on the next frame. */
  lastRep?: RepRecord;
  /** Why visible is false. */
  problem?: 'nobody' | 'crowd' | 'hidden' | 'pose';
  /** Required joints that are missing, unsure or near the edge. */
  hidden?: Joint[];
  repStartX?: number;
  contractedAt?: number;
  zoneSince?: number;
};

export const exercises: Record<Exercise, { title: string; placement: string; limits: string }> = {
  squat: {
    title: 'Bodyweight squat',
    placement: 'Front view only. Stand facing the screen, phone upright at hip height, about 2–3 m away. Keep both shoulders, hips, knees and ankles in view. Stand tall for one second to calibrate, then squat.',
    limits: 'Counts a visible pelvis drop and return to standing. Front view cannot measure squat depth, back rounding or weight distribution.',
  },
  curl: {
    title: 'Bicep curl',
    placement: 'Side view. Place the phone upright at elbow height, about 1–2 m away. Turn your selected side toward the screen. Keep that shoulder, elbow, wrist and hip visible. Begin with your arm down, then curl.',
    limits: 'Counts the selected arm only using its elbow angle. Cannot measure load, wrist rotation or movement hidden behind your body.',
  },
  plank: {
    title: 'Plank',
    placement: 'Side view. Place the phone upright near floor level, about 2–3 m away. Turn your selected side toward the screen. Keep that shoulder, elbow, hip, knee and ankle visible. Use a forearm plank.',
    limits: 'Times visible, approximately horizontal holds and gives a hip-alignment cue. Cannot assess core engagement or spinal position in 3D.',
  },
};

export function initialTracking(): TrackingState {
  return { reps: 0, holdMs: 0, phase: 'ready', candidateAt: 0, calibration: [], visible: false, range: 0, repPeak: 0, repCues: [] };
}

export function loseTracking(state: TrackingState, problem?: TrackingState['problem'], hidden?: Joint[]): TrackingState {
  return {
    ...state, visible: false, phase: 'ready', candidate: undefined, baseline: undefined, calibration: [], lastTimestamp: undefined,
    cueId: undefined, range: 0, repPeak: 0, repCues: [], lastRep: undefined, problem, hidden,
    repStartX: undefined, contractedAt: undefined, zoneSince: undefined,
  };
}

/** The joints each rule needs: both sides for the front-on squat, the chosen side otherwise. */
export function requiredJoints(exercise: Exercise, side: Side): Joint[] {
  return exercise === 'squat'
    ? ['leftShoulder', 'rightShoulder', 'leftHip', 'rightHip', 'leftKnee', 'rightKnee', 'leftAnkle', 'rightAnkle']
    : exercise === 'curl'
      ? [`${side}Shoulder`, `${side}Elbow`, `${side}Wrist`, `${side}Hip`]
      : [`${side}Shoulder`, `${side}Elbow`, `${side}Hip`, `${side}Knee`, `${side}Ankle`];
}

/** The required joints that are missing, unsure (confidence under 0.5) or within 3% of an edge. */
export function hiddenJoints(frame: PoseFrame, required: Joint[]): Joint[] {
  return required.filter(name => {
    const p = frame.joints[name];
    return !p || !Number.isFinite(p.x) || !Number.isFinite(p.y) || !Number.isFinite(p.confidence) || p.confidence < 0.5 || p.x < 0.03 || p.x > 0.97 || p.y < 0.03 || p.y > 0.97;
  });
}

const clamp01 = (value: number) => Math.max(0, Math.min(1, value));

/** Every cue id each rule can report; the profiles name each one (see profiles.test.ts). */
export const TRACKER_CUES = {
  squat: ['knees-in', 'stand-tall'],
  curl: ['elbow-drift', 'torso-swing', 'too-fast'],
  plank: ['hips-sag', 'hips-high'],
} as const satisfies Record<Exercise, readonly CueId[]>;
/** A cue id this rule can report: each rule's `found` takes only these. */
type CueOf<E extends Exercise> = (typeof TRACKER_CUES)[E][number];

/** Safety cues come first, then the profile order; the first one found is shown. */
export const SAFETY: CueId[] = ['knees-in', 'hips-sag'];
function prioritise(found: CueId[]) {
  return [...found.filter(id => SAFETY.includes(id)), ...found.filter(id => !SAFETY.includes(id))];
}

/** Record this frame's range and cues, and emit lastRep on the frame a rep completes. */
function finish(prior: TrackingState, next: TrackingState, found: CueId[], range: number): TrackingState {
  const ordered = prioritise(found);
  const repCues = [...next.repCues];
  for (const id of ordered) if (!repCues.includes(id)) repCues.push(id);
  const repPeak = Math.max(next.repPeak, range);
  const done = next.reps > prior.reps;
  return {
    ...next, range, cueId: ordered[0],
    repPeak: done ? 0 : repPeak, repCues: done ? [] : repCues,
    lastRep: done ? { range: repPeak, cues: repCues } : undefined,
  };
}

function angle(a: Point, b: Point, c: Point, aspect: number) {
  const u = { x: (a.x - b.x) * aspect, y: a.y - b.y };
  const v = { x: (c.x - b.x) * aspect, y: c.y - b.y };
  const length = Math.hypot(u.x, u.y) * Math.hypot(v.x, v.y);
  return length < 0.0001 ? NaN : Math.acos(Math.max(-1, Math.min(1, (u.x * v.x + u.y * v.y) / length))) * 180 / Math.PI;
}

/** Require 250 ms of stable endpoints; a partial rep after a gap never counts. */
function endpoint(state: TrackingState, target: 'extended' | 'contracted' | undefined, time: number): TrackingState {
  if (!target) return { ...state, candidate: undefined };
  if (state.candidate !== target) return { ...state, candidate: target, candidateAt: time };
  if (time - state.candidateAt < 250 || state.phase === target) return state;
  if (target === 'contracted' && state.phase !== 'extended') return state;
  return { ...state, phase: target, reps: state.reps + (target === 'extended' && state.phase === 'contracted' ? 1 : 0) };
}

export function track(state: TrackingState, exercise: Exercise, side: Side, frame: PoseFrame): TrackingState {
  if (!Number.isFinite(frame.timestamp) || frame.timestamp < 0) return loseTracking(state, 'pose');
  if (state.lastTimestamp !== undefined && frame.timestamp <= state.lastTimestamp) return state;
  if (frame.people !== 1) return loseTracking(state, frame.people > 1 ? 'crowd' : 'nobody');
  if (!Number.isFinite(frame.aspectRatio) || frame.aspectRatio <= 0) return loseTracking(state, 'pose');
  const hidden = hiddenJoints(frame, requiredJoints(exercise, side));
  if (hidden.length) return loseTracking(state, 'hidden', hidden);
  const elapsed = state.lastTimestamp === undefined ? 0 : frame.timestamp - state.lastTimestamp;
  const base = elapsed > 500 ? loseTracking(state) : state;
  let next: TrackingState = { ...base, lastTimestamp: frame.timestamp, visible: true, lastRep: undefined, problem: undefined, hidden: undefined };
  const p = (name: Joint) => frame.joints[name]!;
  const shoulder = p(`${side}Shoulder`), hip = p(`${side}Hip`);
  if (exercise === 'squat') {
    const shoulderY = (p('leftShoulder').y + p('rightShoulder').y) / 2;
    const hipY = (p('leftHip').y + p('rightHip').y) / 2;
    const ankleY = (p('leftAnkle').y + p('rightAnkle').y) / 2;
    const torso = hipY - shoulderY;
    const width = Math.abs(p('leftShoulder').x - p('rightShoulder').x) * frame.aspectRatio;
    if (torso < 0.1 || ankleY - shoulderY < 0.35 || width / torso < 0.45) return loseTracking(next, 'pose');
    const legHeight = ankleY - hipY;
    if (!next.baseline) {
      // Stand-tall calibration must be stable and have both knees below the hips.
      const standing = p('leftKnee').y > hipY + 0.1 && p('rightKnee').y > hipY + 0.1 && legHeight > torso * 0.9;
      const samples = standing ? [...next.calibration, legHeight].slice(-10) : [];
      const stable = samples.length === 10 && Math.max(...samples) - Math.min(...samples) < 0.025;
      return { ...next, calibration: samples, baseline: stable ? samples.reduce((a, b) => a + b, 0) / samples.length : undefined, range: 0, cueId: undefined };
    }
    const ratio = legHeight / next.baseline;
    const prior = next;
    next = endpoint(next, ratio > 0.91 ? 'extended' : ratio < 0.72 ? 'contracted' : undefined, frame.timestamp);
    // Resting between the endpoints after a squat, without standing all the way up.
    const settling = next.phase === 'contracted' && ratio >= 0.8 && ratio <= 0.91;
    next = { ...next, zoneSince: settling ? next.zoneSince ?? frame.timestamp : undefined };
    const found: CueOf<'squat'>[] = [];
    const ankleWidth = Math.abs(p('leftAnkle').x - p('rightAnkle').x);
    const kneeWidth = Math.abs(p('leftKnee').x - p('rightKnee').x);
    if (ankleWidth > 0.08 && kneeWidth / ankleWidth < 0.65) found.push('knees-in');
    if (next.zoneSince !== undefined && frame.timestamp - next.zoneSince >= 1500) found.push('stand-tall');
    return finish(prior, next, found, clamp01((0.91 - ratio) / (0.91 - 0.72)));
  }
  if (exercise === 'curl') {
    const elbow = p(`${side}Elbow`), wrist = p(`${side}Wrist`);
    if (hip.y - shoulder.y < 0.12) return loseTracking(next, 'pose');
    const flexion = angle(shoulder, elbow, wrist, frame.aspectRatio);
    if (!Number.isFinite(flexion)) return loseTracking(next, 'pose');
    const torso = hip.y - shoulder.y;
    // The shoulder's resting place is where it sits while the arm is down.
    if (flexion > 150) next = { ...next, repStartX: shoulder.x };
    const prior = next;
    next = endpoint(next, flexion > 150 ? 'extended' : flexion < 65 ? 'contracted' : undefined, frame.timestamp);
    if (next.phase === 'contracted' && prior.phase !== 'contracted') next = { ...next, contractedAt: frame.timestamp };
    const found: CueOf<'curl'>[] = [];
    const drift = Math.abs(elbow.x - shoulder.x) * frame.aspectRatio / torso;
    if (drift > 0.3) found.push('elbow-drift');
    if (flexion <= 150 && next.repStartX !== undefined && Math.abs(shoulder.x - next.repStartX) * frame.aspectRatio / torso > 0.25) found.push('torso-swing');
    if (next.reps > prior.reps && next.contractedAt !== undefined && frame.timestamp - next.contractedAt < 1000) found.push('too-fast');
    return finish(prior, next, found, clamp01((150 - flexion) / (150 - 65)));
  }
  const ankle = p(`${side}Ankle`), knee = p(`${side}Knee`), elbow = p(`${side}Elbow`);
  const span = Math.abs(ankle.x - shoulder.x) * frame.aspectRatio;
  const alignment = angle(shoulder, hip, ankle, frame.aspectRatio);
  const kneeAngle = angle(hip, knee, ankle, frame.aspectRatio);
  const horizontal = span > 0.3 && Math.abs(ankle.y - shoulder.y) / span < 0.45;
  const supported = elbow.y > shoulder.y + 0.03 && Math.abs(elbow.x - shoulder.x) * frame.aspectRatio < 0.15;
  const holding = horizontal && supported && alignment > 155 && kneeAngle > 150;
  // Signed distance of the hip from the shoulder–ankle line, as a share of its length; positive = above.
  const run = (ankle.x - shoulder.x) * frame.aspectRatio, rise = ankle.y - shoulder.y;
  const length = Math.hypot(run, rise);
  const across = ((hip.x - shoulder.x) * frame.aspectRatio * rise - (hip.y - shoulder.y) * run) / length;
  const offLine = length < 0.0001 ? 0 : Math.sign(run) * across / length;
  const found: CueOf<'plank'>[] = horizontal && supported && alignment <= 155 ? [offLine < 0 ? 'hips-sag' : 'hips-high'] : [];
  // Count only adjacent valid hold frames, never a gap or an invalid pose.
  return finish(next, { ...next, phase: holding ? 'extended' : 'ready', holdMs: next.holdMs + (holding && base.phase === 'extended' && elapsed <= 500 ? elapsed : 0) }, found, clamp01(0.5 + offLine / 0.2));
}
