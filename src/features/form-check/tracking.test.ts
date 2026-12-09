import { initialTracking, loseTracking, track, type Exercise, type Joint, type Point, type PoseFrame, type TrackingState } from './tracking';

const point = (x: number, y: number): Point => ({ x, y, confidence: 0.95 });
// Synthetic fixtures test rule behavior only; never used by the camera or app.
function frame(joints: Partial<Record<Joint, Point>>, timestamp = 0): PoseFrame {
  return { timestamp, people: 1, aspectRatio: 0.75, joints };
}
const squat = (hipY = 0.48) => frame({
  leftShoulder: point(0.35, hipY - 0.25), rightShoulder: point(0.65, hipY - 0.25),
  leftHip: point(0.4, hipY), rightHip: point(0.6, hipY),
  leftKnee: point(0.35, 0.7), rightKnee: point(0.65, 0.7),
  leftAnkle: point(0.35, 0.9), rightAnkle: point(0.65, 0.9),
});
const curl = (up: boolean) => frame({
  leftShoulder: point(0.5, 0.2), leftElbow: point(0.5, 0.45),
  leftWrist: up ? point(0.56, 0.23) : point(0.5, 0.7), leftHip: point(0.5, 0.65),
});
const plank = () => frame({
  leftShoulder: point(0.15, 0.4), leftElbow: point(0.15, 0.6), leftHip: point(0.5, 0.4),
  leftKnee: point(0.7, 0.4), leftAnkle: point(0.9, 0.4),
});

function stream(exercise: Exercise) {
  let state = initialTracking();
  let time = 0;
  return {
    get state() { return state; },
    set state(value: TrackingState) { state = value; },
    feed(pose: PoseFrame, samples = 1, interval = 125) {
      for (let i = 0; i < samples; i++) {
        time += interval;
        state = track(state, exercise, 'left', { ...pose, timestamp: time });
      }
      return state;
    },
  };
}

describe('front squat', () => {
  it('calibrates, then counts one complete down/up movement, once', () => {
    const s = stream('squat');
    s.feed(squat(), 15);
    expect(s.state.baseline).toBeCloseTo(0.42);
    expect(s.state.phase).toBe('extended');
    s.feed(squat(0.62), 4);
    expect(s.state.phase).toBe('contracted');
    expect(s.state.reps).toBe(0);
    s.feed(squat(), 10);
    expect(s.state.reps).toBe(1);
  });
  it('does not count shallow movement or unstable endpoint jitter', () => {
    const s = stream('squat');
    s.feed(squat(), 15);
    s.feed(squat(0.55), 4);
    s.feed(squat(), 4);
    s.feed(squat(0.62));
    s.feed(squat(), 4);
    expect(s.state.reps).toBe(0);
  });
  it('rejects side view and forces recalibration after occlusion', () => {
    const s = stream('squat');
    s.feed(squat(), 15);
    s.feed(squat(0.62), 4);
    const side = squat();
    side.joints.leftShoulder = point(0.49, 0.23);
    side.joints.rightShoulder = point(0.51, 0.23);
    expect(s.feed(side).visible).toBe(false);
    expect(s.state.baseline).toBeUndefined();
    s.feed(squat(), 15);
    expect(s.state.reps).toBe(0);
  });
});

describe('selected-arm curls', () => {
  it('requires arm down, curled, then down, with stable endpoints', () => {
    const s = stream('curl');
    s.feed(curl(true), 4);
    s.feed(curl(false), 4);
    expect(s.state.reps).toBe(0);
    s.feed(curl(true), 4);
    s.feed(curl(false), 8);
    expect(s.state.reps).toBe(1);
  });
  it('discards a partial rep after a frame gap or visibility loss', () => {
    for (const gap of [true, false]) {
      const s = stream('curl');
      s.feed(curl(false), 4);
      s.feed(curl(true), 4);
      if (gap) s.feed(curl(false), 1, 800);
      else s.feed(frame({}));
      s.feed(curl(false), 4);
      expect(s.state.reps).toBe(0);
    }
  });
  it('tracks the right side independently and handles horizontal mirroring', () => {
    let state = initialTracking();
    let time = 0;
    for (const up of [false, true, false]) {
      const pose = curl(up);
      const joints = Object.fromEntries(Object.entries(pose.joints).map(([name, p]) => [name.replace('left', 'right'), { ...p, x: 1 - p.x }]));
      for (let i = 0; i < 4; i++) {
        time += 125;
        state = track(state, 'curl', 'right', { ...pose, joints, timestamp: time });
      }
    }
    expect(state.reps).toBe(1);
  });
});

describe('plank timing', () => {
  it('times only consecutive visible, horizontal aligned frames', () => {
    const s = stream('plank');
    expect(s.feed(plank(), 5).holdMs).toBe(500);
    s.feed(frame({}));
    expect(s.feed(plank()).holdMs).toBe(500);
    expect(s.feed(plank()).holdMs).toBe(625);
    expect(s.feed(plank(), 1, 3000).holdMs).toBe(625);
  });
  it('does not time standing poses, bent legs, or lifted hips', () => {
    const s = stream('plank');
    const bent = plank(); bent.joints.leftKnee = point(0.7, 0.65);
    const lifted = plank(); lifted.joints.leftHip = point(0.5, 0.15);
    s.feed(squat(), 5);
    s.feed(bent, 5);
    s.feed(lifted, 5);
    expect(s.state.holdMs).toBe(0);
  });
});

describe('visibility and invalid input', () => {
  it.each([
    ['missing joint', { leftWrist: undefined }],
    ['low confidence', { leftWrist: { ...point(0.5, 0.7), confidence: 0.49 } }],
    ['edge of frame', { leftWrist: point(0.99, 0.7) }],
    ['nonfinite position', { leftWrist: point(NaN, 0.7) }],
    ['nonfinite confidence', { leftWrist: { ...point(0.5, 0.7), confidence: NaN } }],
  ])('rejects %s', (_name, override) => {
    const pose = curl(false);
    pose.joints = { ...pose.joints, ...override };
    expect(track(initialTracking(), 'curl', 'left', pose).visible).toBe(false);
  });
  it.each([0, 2])('rejects %i people', people => {
    expect(track(initialTracking(), 'curl', 'left', { ...curl(false), people }).visible).toBe(false);
  });
  it('ignores duplicate and out-of-order frames and resets transient state on stop', () => {
    const state = track(initialTracking(), 'curl', 'left', { ...curl(false), timestamp: 1000 });
    expect(track(state, 'curl', 'left', { ...curl(true), timestamp: 999 })).toBe(state);
    expect(track(state, 'curl', 'left', { ...curl(true), timestamp: 1000 })).toBe(state);
    expect(loseTracking({ ...state, reps: 3, holdMs: 1000 })).toMatchObject({ reps: 3, holdMs: 1000, phase: 'ready', visible: false, lastTimestamp: undefined });
  });
});

const curlMid = () => frame({
  leftShoulder: point(0.5, 0.2), leftElbow: point(0.5, 0.45), leftWrist: point(0.6, 0.45), leftHip: point(0.5, 0.65),
});
const curlDrift = () => frame({
  leftShoulder: point(0.5, 0.2), leftElbow: point(0.8, 0.45), leftWrist: point(0.86, 0.23), leftHip: point(0.5, 0.65),
});

describe('cue ids, range and rep events', () => {
  it('range follows flexion for a curl', () => {
    const s = stream('curl');
    expect(s.feed(curl(false)).range).toBeCloseTo(0);
    expect(s.feed(curlMid()).range).toBeCloseTo(60 / 85, 2);
    expect(s.feed(curl(true)).range).toBeCloseTo(1);
    expect(s.state.repPeak).toBeCloseTo(1);
  });
  it('a completed rep emits lastRep with its peak and cues', () => {
    const s = stream('curl');
    s.feed(curl(false), 4);
    s.feed(curlDrift(), 4);
    expect(s.state.repCues).toEqual(['elbow-drift']);
    s.feed(curlMid(), 9);
    s.feed(curl(false), 3);
    expect(s.state.reps).toBe(1);
    expect(s.state.lastRep?.range).toBeCloseTo(1);
    expect(s.state.lastRep?.cues).toEqual(['elbow-drift']);
    expect(s.state.repPeak).toBe(0);
    expect(s.state.repCues).toEqual([]);
    s.feed(curl(false));
    expect(s.state.lastRep).toBeUndefined();
  });
  it('reps never count from frames with two people', () => {
    const s = stream('curl');
    for (const up of [false, true, false]) s.feed({ ...curl(up), people: 2 }, 6);
    expect(s.state.reps).toBe(0);
    expect(s.state.problem).toBe('crowd');
    expect(s.feed({ ...curl(false), people: 0 }).problem).toBe('nobody');
  });
  it('hidden lists the missing joints', () => {
    const pose = curl(false);
    pose.joints = { ...pose.joints, leftWrist: undefined, leftHip: { ...point(0.5, 0.65), confidence: 0.2 } };
    const state = track(initialTracking(), 'curl', 'left', pose);
    expect(state).toMatchObject({ visible: false, problem: 'hidden' });
    expect(state.hidden).toEqual(['leftWrist', 'leftHip']);
  });
  it('plank sag and high map to their cue ids', () => {
    const sag = plank(); sag.joints.leftHip = point(0.5, 0.5);
    const high = plank(); high.joints.leftHip = point(0.5, 0.3);
    expect(stream('plank').feed(sag).cueId).toBe('hips-sag');
    expect(stream('plank').feed(high).cueId).toBe('hips-high');
    expect(stream('plank').feed(plank()).cueId).toBeUndefined();
    expect(stream('plank').feed(sag).range).toBeLessThan(0.5);
    expect(stream('plank').feed(high).range).toBeGreaterThan(0.5);
    expect(stream('plank').feed(plank()).range).toBeCloseTo(0.5);
  });
  it('a bent knee with the hips in line gives no hip cue, and a straight hold gives none', () => {
    const bent = plank(); bent.joints.leftKnee = point(0.7, 0.65);
    expect(stream('plank').feed(bent).cueId).toBeUndefined();
    expect(stream('plank').feed(plank(), 5).cueId).toBeUndefined();
  });
  it('knees-in maps to its cue id', () => {
    const s = stream('squat');
    s.feed(squat(), 15);
    const pose = squat();
    pose.joints.leftKnee = point(0.45, 0.7); pose.joints.rightKnee = point(0.55, 0.7);
    expect(s.feed(pose).cueId).toBe('knees-in');
    expect(s.feed(squat(0.56)).range).toBeCloseTo((0.91 - 0.34 / 0.42) / 0.19, 1);
  });
  it('too-fast, torso-swing and stand-tall are detected', () => {
    const fast = stream('curl');
    fast.feed(curl(false), 4);
    fast.feed(curl(true), 4);
    fast.feed(curl(false), 3);
    expect(fast.state.reps).toBe(1);
    expect(fast.state.cueId).toBe('too-fast');
    expect(fast.state.lastRep?.cues).toContain('too-fast');

    const swing = stream('curl');
    swing.feed(curl(false), 2);
    const swung = frame({
      leftShoulder: point(0.8, 0.2), leftElbow: point(0.8, 0.45), leftWrist: point(0.9, 0.45), leftHip: point(0.5, 0.65),
    });
    expect(swing.feed(swung).cueId).toBe('torso-swing');

    const tall = stream('squat');
    tall.feed(squat(), 15);
    tall.feed(squat(0.62), 4);
    expect(tall.state.phase).toBe('contracted');
    expect(tall.feed(squat(0.543), 8).cueId).toBeUndefined();
    expect(tall.feed(squat(0.543), 6).cueId).toBe('stand-tall');
  });
  it('problem and hidden clear on a good frame', () => {
    const s = stream('curl');
    const pose = curl(false);
    pose.joints = { ...pose.joints, leftWrist: undefined };
    expect(s.feed(pose).hidden).toEqual(['leftWrist']);
    expect(s.feed(curl(false))).toMatchObject({ visible: true, problem: undefined, hidden: undefined });
  });
});
