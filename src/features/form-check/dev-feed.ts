/**
 * The dev demo feed: replays a move through the same `frame` path the camera uses, so every phase
 * can be seen on a simulator with no camera. Two seconds of standing still, then the move's
 * synthetic frames (the lead covers Get in frame and the countdown), at the camera's 8 a second.
 */
import type { MoveProfile } from './moves/types';
import { curlFrames, FRAME_MS, plankFrames, squatFrames, type TimedFrame } from './synthetic-frames';
import type { PoseFrame, Side } from './tracking';

const STILL_MS = 2000;
const LEAD_MS = 2500;

function framesFor(move: MoveProfile, side: Side): TimedFrame[] {
  const { goal, tracker } = move;
  if (tracker === 'plank') return plankFrames(goal.type === 'hold' ? goal.seconds : 30, { side, start: 0 });
  const reps = goal.type === 'reps' ? goal.reps : 0;
  return tracker === 'squat' ? squatFrames(reps, { start: 0, lead: LEAD_MS }) : curlFrames(reps, { side, start: 0, lead: LEAD_MS });
}

/** Starts the replay; returns a function that stops it. */
export function startDevFeed(move: MoveProfile, onFrame: (frame: PoseFrame) => void, side: Side = 'left'): () => void {
  const frames = framesFor(move, side);
  const still = Array<PoseFrame>(Math.round(STILL_MS / FRAME_MS)).fill(frames[0].frame);
  const queue = [...still, ...frames.map(({ frame }) => frame)];
  let next = 0;
  const timer = setInterval(() => {
    if (next >= queue.length) return clearInterval(timer);
    onFrame({ ...queue[next++], timestamp: Date.now() });
  }, FRAME_MS);
  return () => clearInterval(timer);
}
