/**
 * One Form check set as a pure state machine: camera ask → Get in frame → countdown → live set ⇄
 * interruptions → done. The screens render its state and send it events; nothing here reads a
 * clock. `frame.timestamp` (capture time) only feeds `track()`; every timing rule below uses the
 * event's `now` (`Date.now()` from the screen). An event that doesn't apply to the current phase
 * returns the same state object.
 */
import type { CueId, Goal, MoveProfile } from './moves/types';
import type { RepRecord, SetResult } from './store';
import { hiddenJoints, initialTracking, loseTracking, requiredJoints, track, type Exercise, type PoseFrame, type Side, type TrackingState } from './tracking';

export type Phase = 'ask' | 'frame' | 'countdown' | 'live' | 'checkIn' | 'lost' | 'paused' | 'resume' | 'done';
export type FrameCheck = { steady: boolean; inView: boolean; light: boolean; onlyYou: boolean };
export type SessionState = {
  phase: Phase;
  move: MoveProfile;
  side: Side;
  goal: Goal;
  /** Outside `live`, `reps` and `holdMs` hold the set's count: the countdown never adds to them. */
  tracking: TrackingState;
  checks: FrameCheck;
  /** When all four checks last turned true in Get in frame. */
  readySince?: number;
  /** Something is open over Get in frame (the voice sheet): the checks keep up, but nothing starts. */
  held?: boolean;
  /** 3, 2, 1 while phase is countdown. */
  countdown: number;
  countdownAt?: number;
  /** One per counted rep, so `records.length === tracking.reps`. */
  records: RepRecord[];
  /** Mirrors `tracking.holdMs` during the set. */
  holdMs: number;
  /**
   * A hold has no reps, so it keeps one record while live: the range of the last frame that saw
   * you and each cue the tracker reported, muted ones left out (as on screen).
   */
  holdRecord: RepRecord;
  /** The cue on screen, shown since `since`. Only set while live. */
  cue?: { id: CueId; since: number };
  /** Internal: when the tracker last reported the shown cue. */
  cueSeenAt?: number;
  lastFrameAt?: number;
  /** Internal: when the current run of frames without you began (live, checkIn, lost). */
  problemSince?: number;
  /** Set by `background`; a tap carries no clock, so it leaves this unset. */
  pausedAt?: number;
  pausedBy?: 'tap' | 'background';
  hurt?: string;
  endedAt?: number;
};
export type SessionEvent =
  | { type: 'allowed'; now: number } | { type: 'frame'; frame: PoseFrame; now: number } | { type: 'tick'; now: number }
  | { type: 'tap' } | { type: 'carryOn'; now: number } | { type: 'end'; now: number } | { type: 'hurt'; area: string; now: number }
  | { type: 'background'; now: number } | { type: 'redo'; now: number } | { type: 'hold'; held: boolean }
  /** The camera stopped by itself (iOS interrupted it); only Carry on starts it again. */
  | { type: 'cameraStopped'; now: number }
  /** Cancel on Get in frame or the countdown, once the set has something to keep. */
  | { type: 'cancel' };

/** All four checks hold this long before the countdown starts. */
const READY_MS = 1000;
/** One countdown step; the countdown is three of them. */
const STEP_MS = 1000;
/** A frame within this long keeps the stream steady; this long without you interrupts the set. */
const GAP_MS = 750;
/** A shown cue keeps its place this long, and stays this long after the tracker stops reporting it. */
const CUE_MS = 2500;
/** Mean confidence of the required joints that counts as enough light. */
const LIGHT = 0.6;

const IN_SET: Phase[] = ['live', 'checkIn', 'lost'];
const STOPPED: Phase[] = ['paused', 'resume'];
/** The camera runs in these phases and in no others, so leaving one stops it and entering one restarts it. */
export const CAMERA_PHASES: Phase[] = ['frame', 'countdown', ...IN_SET];
const NO_CHECKS: FrameCheck = { steady: false, inView: false, light: false, onlyYou: false };

/** Nothing to keep yet: no reps, or under a second held (it would show as 0:00). */
export function isEmpty(state: SessionState) {
  return state.goal.type === 'hold' ? state.holdMs < 1000 : state.tracking.reps === 0;
}

export function startSession(move: MoveProfile, side: Side, goal: Goal, cameraKnownAllowed: boolean): SessionState {
  return {
    phase: cameraKnownAllowed ? 'frame' : 'ask', move, side, goal, tracking: initialTracking(),
    checks: NO_CHECKS, countdown: 3, records: [], holdMs: 0, holdRecord: { range: 0, cues: [] },
  };
}

export function reduce(state: SessionState, event: SessionEvent, mutedCues: CueId[]): SessionState {
  const { phase } = state;
  switch (event.type) {
    case 'allowed':
      return phase === 'ask' ? { ...state, phase: 'frame' } : state;
    case 'frame':
      return onFrame(state, event.frame, event.now, mutedCues);
    case 'tick':
      return onTick(state, event.now, mutedCues);
    case 'tap':
      return IN_SET.includes(phase) ? { ...offScreen(state), phase: 'paused', pausedBy: 'tap' } : state;
    case 'background':
      if (!CAMERA_PHASES.includes(phase)) return state;
      // Nothing to pick up yet: Get in frame again once you're back.
      if ((phase === 'frame' || phase === 'countdown') && isEmpty(state)) return reframe(state);
      return toResume(state, event.now);
    case 'cameraStopped':
      return CAMERA_PHASES.includes(phase) ? toResume(state, event.now) : state;
    case 'carryOn': {
      if (!STOPPED.includes(phase)) return state;
      if (phase === 'resume') return reframe(state);
      // No partial rep carries over, and the squat calibrates again during the countdown.
      return toCountdown({ ...state, tracking: loseTracking(state.tracking), pausedAt: undefined, pausedBy: undefined }, event.now);
    }
    case 'end':
      return [...IN_SET, ...STOPPED].includes(phase) ? { ...offScreen(state), phase: 'done', endedAt: event.now } : state;
    case 'hurt':
      return [...IN_SET, ...STOPPED].includes(phase) ? { ...offScreen(state), phase: 'done', endedAt: event.now, hurt: event.area } : state;
    case 'redo':
      return phase === 'resume' ? startSession(state.move, state.side, state.goal, true) : state;
    case 'hold':
      // Let go, the countdown waits for a fresh second of all four checks.
      return state.held === event.held ? state : { ...state, held: event.held, readySince: undefined };
    case 'cancel':
      // Back to Paused, where the set can end with what it has; before that, the screen just leaves.
      return (phase === 'frame' || phase === 'countdown') && !isEmpty(state)
        ? { ...offScreen(state), phase: 'paused', pausedBy: 'tap', readySince: undefined }
        : state;
  }
}

export function resultOf(state: SessionState): Omit<SetResult, 'id'> {
  const { move, side, goal, records, holdRecord, hurt } = state;
  return {
    move: move.id, side, goal, reps: state.tracking.reps,
    ...(goal.type === 'hold' ? { holdSeconds: Math.round(state.holdMs / 1000) } : {}),
    // A hold's one record, kept once a cue came up.
    records: goal.type === 'hold' ? (holdRecord.cues.length ? [holdRecord] : []) : records,
    // Only a done state has endedAt; otherwise the last moment the set saw you.
    endedAt: state.endedAt ?? state.lastFrameAt ?? 0,
    ...(hurt !== undefined ? { hurt } : {}),
  };
}

function onFrame(state: SessionState, frame: PoseFrame, now: number, muted: CueId[]): SessionState {
  // A guide move has no tracker, so the camera has nothing to check or count.
  const exercise = state.move.tracker;
  if (!exercise) return state;
  if (state.phase === 'frame') return checkFrame(state, frame, now, exercise);
  if (state.phase === 'countdown') {
    // Countdown frames settle the tracker (and calibrate the squat) but never count.
    const tracked = track(state.tracking, exercise, state.side, frame);
    const tracking = { ...tracked, reps: state.tracking.reps, holdMs: state.tracking.holdMs, lastRep: undefined };
    return countDown({ ...state, tracking, lastFrameAt: now }, now);
  }
  if (!IN_SET.includes(state.phase)) return state;

  const tracking = track(state.tracking, exercise, state.side, frame);
  // A duplicate or out-of-order frame returns the same tracking state, lastRep included: only a
  // higher count is a new rep.
  const counted = tracking.reps > state.tracking.reps;
  const records = counted ? [...state.records, tracking.lastRep ?? { range: tracking.range, cues: [] }] : state.records;
  let next: SessionState = { ...state, tracking, records, holdMs: tracking.holdMs, holdRecord: held(state, tracking, muted), lastFrameAt: now };
  const { goal } = state;
  if (goal.type === 'reps' ? tracking.reps >= goal.reps : tracking.holdMs >= goal.seconds * 1000) {
    return { ...offScreen(next), phase: 'done', endedAt: now };
  }
  if (tracking.visible) {
    next = { ...next, phase: 'live', problemSince: undefined };
  } else {
    const since = state.problemSince ?? now;
    const phase = now - since < GAP_MS ? state.phase : tracking.problem === 'nobody' ? 'checkIn' : 'lost';
    next = { ...next, phase, problemSince: since };
  }
  return next.phase === 'live' ? withCue(next, tracking.cueId, now, muted) : { ...next, cue: undefined, cueSeenAt: undefined };
}

function onTick(state: SessionState, now: number, muted: CueId[]): SessionState {
  const quiet = now - (state.lastFrameAt ?? -Infinity) >= GAP_MS;
  switch (state.phase) {
    case 'frame': {
      if (quiet === !state.checks.steady) return ready(state, now);
      return ready({ ...state, checks: { ...state.checks, steady: !quiet } }, now);
    }
    case 'countdown':
      return countDown(state, now);
    case 'live':
    case 'lost':
      if (quiet) return { ...offScreen(state), phase: 'checkIn' };
      return state.phase === 'live' ? withCue(state, undefined, now, muted) : state;
    default:
      return state;
  }
}

/** Get in frame: the four checks from this frame, without tracking. */
function checkFrame(state: SessionState, frame: PoseFrame, now: number, exercise: Exercise): SessionState {
  const required = requiredJoints(exercise, state.side);
  const confidence = required.reduce((sum, name) => {
    const c = frame.joints[name]?.confidence;
    return sum + (c !== undefined && Number.isFinite(c) ? c : 0);
  }, 0) / required.length;
  const checks: FrameCheck = {
    steady: true,
    inView: hiddenJoints(frame, required).length === 0,
    light: confidence >= LIGHT,
    onlyYou: frame.people === 1,
  };
  return ready({ ...state, checks, lastFrameAt: now }, now);
}

/** Starts the countdown once all four checks have held for a second, unless Get in frame is held. */
function ready(state: SessionState, now: number): SessionState {
  const { steady, inView, light, onlyYou } = state.checks;
  const readySince = !state.held && steady && inView && light && onlyYou ? state.readySince ?? now : undefined;
  if (readySince !== undefined && now - readySince >= READY_MS) return toCountdown(state, now);
  return readySince === state.readySince ? state : { ...state, readySince };
}

function toCountdown(state: SessionState, now: number): SessionState {
  return { ...state, phase: 'countdown', countdown: 3, countdownAt: now, readySince: undefined, problemSince: undefined };
}

function countDown(state: SessionState, now: number): SessionState {
  const elapsed = Math.max(0, now - (state.countdownAt ?? now));
  if (elapsed >= 3 * STEP_MS) {
    return { ...state, phase: 'live', tracking: { ...state.tracking, lastRep: undefined, repPeak: 0, repCues: [] }, problemSince: undefined };
  }
  const countdown = 3 - Math.floor(elapsed / STEP_MS);
  return countdown === state.countdown ? state : { ...state, countdown };
}

/** Interrupted: Pick up where you left off? */
function toResume(state: SessionState, now: number): SessionState {
  return { ...offScreen(state), phase: 'resume', pausedAt: now, pausedBy: 'background', readySince: undefined };
}

/**
 * Get in frame again after an interruption. The phone may have moved, so the four checks start
 * over from frames seen from now on; no partial rep carries over, and the squat calibrates again.
 */
function reframe(state: SessionState): SessionState {
  return {
    ...offScreen(state), phase: 'frame', tracking: loseTracking(state.tracking), checks: NO_CHECKS,
    readySince: undefined, lastFrameAt: undefined, pausedAt: undefined, pausedBy: undefined,
  };
}

/** Leaving the live screen: no cue, and the next run without you starts fresh. */
function offScreen(state: SessionState): SessionState {
  return { ...state, cue: undefined, cueSeenAt: undefined, problemSince: undefined };
}

const isSafety = (move: MoveProfile, id: CueId) => move.cues.find(cue => cue.id === id)?.safety === true;
/** A muted cue never shows unless its profile entry is a safety cue. */
const shows = (move: MoveProfile, id: CueId, muted: CueId[]) => isSafety(move, id) || !muted.includes(id);

/** A hold's record after this frame: only a frame that sees you changes it. */
function held(state: SessionState, tracking: TrackingState, muted: CueId[]): RepRecord {
  const { holdRecord } = state;
  if (state.goal.type !== 'hold' || !tracking.visible) return holdRecord;
  const id = tracking.cueId;
  const fresh = id !== undefined && shows(state.move, id, muted) && !holdRecord.cues.includes(id);
  return { range: tracking.range, cues: fresh ? [...holdRecord.cues, id] : holdRecord.cues };
}

/**
 * The cue to show while live. A muted cue never shows unless its profile entry is a safety cue. A
 * new cue replaces the shown one only when none is shown, the shown one is 2.5 s old, or the new
 * one is a safety cue; a shown cue clears 2.5 s after the tracker last reported it.
 */
function withCue(state: SessionState, reported: CueId | undefined, now: number, muted: CueId[]): SessionState {
  const safety = (id: CueId) => isSafety(state.move, id);
  const allowed = (id: CueId) => shows(state.move, id, muted);
  const id = reported !== undefined && allowed(reported) ? reported : undefined;
  let cue = state.cue && allowed(state.cue.id) ? state.cue : undefined;
  let seen = cue ? state.cueSeenAt : undefined;
  if (cue && id === cue.id) seen = now;
  else if (id !== undefined && (!cue || now - cue.since >= CUE_MS || safety(id))) {
    cue = { id, since: now };
    seen = now;
  }
  if (cue && now - (seen ?? cue.since) >= CUE_MS) {
    cue = undefined;
    seen = undefined;
  }
  return cue === state.cue && seen === state.cueSeenAt ? state : { ...state, cue, cueSeenAt: seen };
}
