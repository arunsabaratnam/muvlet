/**
 * Plausible pose frames for tests and the dev demo feed (Task 8 replays them in __DEV__ when no
 * camera is mounted). Built from the joints Seif's tracking tests use, 8 a second (125 ms apart)
 * from `opts.start ?? 0`. `at` is the screen clock (`now`) to send with each frame; the frame's
 * capture `timestamp` is the same. A `lead` spans that many ms of standing still, both ends
 * included, before the first rep: 4000 covers Get in frame (1 s) and the countdown (3 s).
 */
import type { Joint, Point, PoseFrame, Side } from './tracking';

export type TimedFrame = { frame: PoseFrame; at: number };
type Joints = Partial<Record<Joint, Point>>;
type Options = {
  /** The first frame's clock, ms. Default 0. */
  start?: number;
  /** The side turned toward the phone. Default left. */
  side?: Side;
};

export const FRAME_MS = 125;
const ASPECT = 0.75;

const point = (x: number, y: number): Point => ({ x, y, confidence: 0.95 });
/** Slow at both ends, like a real movement. */
const ease = (t: number) => (1 - Math.cos(Math.PI * t)) / 2;
/** `count` frames moving from one value to another, ending on `to`. */
const move = (count: number, from: number, to: number) => Array.from({ length: count }, (_, i) => from + (to - from) * ease((i + 1) / count));
const hold = (count: number, value: number) => Array<number>(count).fill(value);
/** Frames spanning `ms`, both ends included. */
const span = (ms: number) => Math.round(ms / FRAME_MS) + 1;

/** Side views are drawn with the left side toward the phone; the right side is the same pose flipped. */
function flipped(joints: Joints): Joints {
  const out: Joints = {};
  for (const [name, p] of Object.entries(joints) as [Joint, Point][]) out[name.replace('left', 'right') as Joint] = { ...p, x: 1 - p.x };
  return out;
}

function timed(poses: Joints[], opts: Options, people = 1): TimedFrame[] {
  const start = opts.start ?? 0;
  return poses.map((pose, i) => {
    const at = start + i * FRAME_MS;
    const joints = opts.side === 'right' ? flipped(pose) : pose;
    return { at, frame: { timestamp: at, aspectRatio: ASPECT, people, joints } };
  });
}

/** Forearm angle from hanging straight down at the top of a curl (elbow flexion about 12°). */
const CURL_TOP = 168;

/** Side-on, arm at `angle`; `drift` moves the elbow forward of the shoulder. */
function curlPose(angle: number, drift = 0): Joints {
  const elbow = point(0.5 + drift, 0.45);
  const r = (angle * Math.PI) / 180;
  return {
    leftShoulder: point(0.5, 0.2),
    leftElbow: elbow,
    leftWrist: point(elbow.x + (Math.sin(r) * 0.25) / ASPECT, elbow.y + Math.cos(r) * 0.25),
    leftHip: point(0.5, 0.65),
  };
}

/**
 * Curls at the profile tempo: up in 1 s, hold 0.5 s, down in 2 s, rest 0.5 s. `fast` lowers in
 * 375 ms (Slow on the way down); `drift` swings the elbow forward near the top (Keep your elbow by
 * your side). `lead` defaults to 500 ms.
 */
export function curlFrames(reps: number, opts: Options & { lead?: number; fast?: boolean; drift?: boolean } = {}): TimedFrame[] {
  const angles = hold(span(opts.lead ?? 500), 0);
  for (let rep = 0; rep < reps; rep++) {
    angles.push(
      ...move(8, 0, CURL_TOP),
      ...hold(opts.fast ? 1 : 4, CURL_TOP),
      ...move(opts.fast ? 3 : 16, CURL_TOP, 0),
      ...hold(4, 0),
    );
  }
  return timed(angles.map(angle => curlPose(angle, opts.drift ? 0.25 * (angle / CURL_TOP) ** 2 : 0)), opts);
}

/** Front-on, both sides; `hipY` 0.48 is standing tall, 0.62 the bottom of the squat. */
function squatPose(hipY: number): Joints {
  return {
    leftShoulder: point(0.35, hipY - 0.25), rightShoulder: point(0.65, hipY - 0.25),
    leftHip: point(0.4, hipY), rightHip: point(0.6, hipY),
    leftKnee: point(0.35, 0.7), rightKnee: point(0.65, 0.7),
    leftAnkle: point(0.35, 0.9), rightAnkle: point(0.65, 0.9),
  };
}

/**
 * Squats at the profile tempo: down in 2 s, hold 0.5 s, up in 1 s, stand 0.5 s. `lead` defaults
 * to 2000 ms of standing tall, enough for the stand-tall calibration.
 */
export function squatFrames(reps: number, opts: { start?: number; lead?: number } = {}): TimedFrame[] {
  const top = 0.48, bottom = 0.62;
  const hips = hold(span(opts.lead ?? 2000), top);
  for (let rep = 0; rep < reps; rep++) {
    hips.push(...move(16, top, bottom), ...hold(4, bottom), ...move(8, bottom, top), ...hold(4, top));
  }
  return timed(hips.map(squatPose), { start: opts.start });
}

/** A forearm plank held for `seconds` (both ends included); `hips` sag or high gives the hip cues. */
export function plankFrames(seconds: number, opts: Options & { hips?: 'level' | 'sag' | 'high' } = {}): TimedFrame[] {
  const hipY = { level: 0.4, sag: 0.5, high: 0.3 }[opts.hips ?? 'level'];
  const pose: Joints = {
    leftShoulder: point(0.15, 0.4), leftElbow: point(0.15, 0.6), leftHip: point(0.5, hipY),
    leftKnee: point(0.7, 0.4), leftAnkle: point(0.9, 0.4),
  };
  return timed(Array<Joints>(span(seconds * 1000)).fill(pose), opts);
}

/** Someone else in frame while you rest between curls. */
export function crowdFrames(count: number, opts: Options = {}): TimedFrame[] {
  return timed(Array<Joints>(count).fill(curlPose(0)), opts, 2);
}

/** Resting between curls with the wrist out of sight. */
export function hiddenFrames(count: number, opts: Options = {}): TimedFrame[] {
  const { leftWrist: _hidden, ...pose } = curlPose(0);
  return timed(Array<Joints>(count).fill(pose), opts);
}
