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
