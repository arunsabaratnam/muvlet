/** Detector-independent rules. Coordinates: upright, unmirrored, top-left origin. */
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
  cue: string;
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
  return { reps: 0, holdMs: 0, phase: 'ready', candidateAt: 0, calibration: [], visible: false, cue: 'Waiting for a clear view…' };
}

export function loseTracking(state: TrackingState, cue = 'Tracking lost — step into view.'): TrackingState {
  return { ...state, visible: false, phase: 'ready', candidate: undefined, baseline: undefined, calibration: [], lastTimestamp: undefined, cue };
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
  if (!Number.isFinite(frame.timestamp) || frame.timestamp < 0) return loseTracking(state);
  if (state.lastTimestamp !== undefined && frame.timestamp <= state.lastTimestamp) return state;
  if (frame.people !== 1) return loseTracking(state, frame.people > 1 ? 'One person at a time, please.' : 'No person detected — step into view.');
  if (!Number.isFinite(frame.aspectRatio) || frame.aspectRatio <= 0) return loseTracking(state);
  const required: Joint[] = exercise === 'squat'
    ? ['leftShoulder', 'rightShoulder', 'leftHip', 'rightHip', 'leftKnee', 'rightKnee', 'leftAnkle', 'rightAnkle']
    : exercise === 'curl'
      ? [`${side}Shoulder`, `${side}Elbow`, `${side}Wrist`, `${side}Hip`]
      : [`${side}Shoulder`, `${side}Elbow`, `${side}Hip`, `${side}Knee`, `${side}Ankle`];
  if (required.some(name => {
    const p = frame.joints[name];
    return !p || !Number.isFinite(p.x) || !Number.isFinite(p.y) || !Number.isFinite(p.confidence) || p.confidence < 0.5 || p.x < 0.03 || p.x > 0.97 || p.y < 0.03 || p.y > 0.97;
  })) return loseTracking(state, 'Move back or adjust the phone — required joints are hidden or near the edge.');
  const elapsed = state.lastTimestamp === undefined ? 0 : frame.timestamp - state.lastTimestamp;
  const base = elapsed > 500 ? loseTracking(state) : state;
  let next: TrackingState = { ...base, lastTimestamp: frame.timestamp, visible: true };
  const p = (name: Joint) => frame.joints[name]!;
  const shoulder = p(`${side}Shoulder`), hip = p(`${side}Hip`);
  if (exercise === 'squat') {
    const shoulderY = (p('leftShoulder').y + p('rightShoulder').y) / 2;
    const hipY = (p('leftHip').y + p('rightHip').y) / 2;
    const ankleY = (p('leftAnkle').y + p('rightAnkle').y) / 2;
    const torso = hipY - shoulderY;
    const width = Math.abs(p('leftShoulder').x - p('rightShoulder').x) * frame.aspectRatio;
    if (torso < 0.1 || ankleY - shoulderY < 0.35 || width / torso < 0.45) return loseTracking(next, 'Face the camera with your whole body visible.');
    const legHeight = ankleY - hipY;
    if (!next.baseline) {
      // Stand-tall calibration must be stable and have both knees below the hips.
      const standing = p('leftKnee').y > hipY + 0.1 && p('rightKnee').y > hipY + 0.1 && legHeight > torso * 0.9;
      const samples = standing ? [...next.calibration, legHeight].slice(-10) : [];
      const stable = samples.length === 10 && Math.max(...samples) - Math.min(...samples) < 0.025;
      return { ...next, calibration: samples, baseline: stable ? samples.reduce((a, b) => a + b, 0) / samples.length : undefined, cue: 'Stand tall and still to calibrate.' };
    }
    const ratio = legHeight / next.baseline;
    next = endpoint(next, ratio > 0.91 ? 'extended' : ratio < 0.72 ? 'contracted' : undefined, frame.timestamp);
    const ankleWidth = Math.abs(p('leftAnkle').x - p('rightAnkle').x);
    const kneeWidth = Math.abs(p('leftKnee').x - p('rightKnee').x);
    return { ...next, cue: ankleWidth > 0.08 && kneeWidth / ankleWidth < 0.65 ? 'Your knees appear closer together than your ankles.' : next.phase === 'contracted' ? 'Return to standing.' : 'Keep facing the camera; move at a steady pace.' };
  }
  if (exercise === 'curl') {
    const elbow = p(`${side}Elbow`), wrist = p(`${side}Wrist`);
    if (hip.y - shoulder.y < 0.12) return loseTracking(next, 'Stand upright with your selected arm in side view.');
    const flexion = angle(shoulder, elbow, wrist, frame.aspectRatio);
    if (!Number.isFinite(flexion)) return loseTracking(next);
    next = endpoint(next, flexion > 150 ? 'extended' : flexion < 65 ? 'contracted' : undefined, frame.timestamp);
    const drift = Math.abs(elbow.x - shoulder.x) * frame.aspectRatio / (hip.y - shoulder.y);
    return { ...next, cue: drift > 0.3 ? 'Your elbow is moving away from your side.' : next.phase === 'contracted' ? 'Lower your arm with control.' : 'Start arm down, then curl the selected arm.' };
  }
  const ankle = p(`${side}Ankle`), knee = p(`${side}Knee`), elbow = p(`${side}Elbow`);
  const span = Math.abs(ankle.x - shoulder.x) * frame.aspectRatio;
  const alignment = angle(shoulder, hip, ankle, frame.aspectRatio);
  const kneeAngle = angle(hip, knee, ankle, frame.aspectRatio);
  const horizontal = span > 0.3 && Math.abs(ankle.y - shoulder.y) / span < 0.45;
  const supported = elbow.y > shoulder.y + 0.03 && Math.abs(elbow.x - shoulder.x) * frame.aspectRatio < 0.15;
  const holding = horizontal && supported && alignment > 155 && kneeAngle > 150;
  // Count only adjacent valid hold frames, never a gap or an invalid pose.
  return { ...next, phase: holding ? 'extended' : 'ready', holdMs: next.holdMs + (holding && base.phase === 'extended' && elapsed <= 500 ? elapsed : 0), cue: holding ? 'Hold steady — hips approximately in line.' : horizontal && supported ? 'Bring your hips and legs into a straighter line.' : 'Use a side-on forearm plank, with shoulder above elbow.' };
}
