import { moveById } from './moves/profiles';
import type { CueId, Goal, MoveProfile } from './moves/types';
import { reduce, resultOf, startSession, type SessionEvent, type SessionState } from './session';
import type { RepRecord } from './store';
import { crowdFrames, curlFrames, FRAME_MS, hiddenFrames, plankFrames, squatFrames, type TimedFrame } from './synthetic-frames';
import { initialTracking, track, type Exercise, type Joint, type Side } from './tracking';

const curl = moveById('bicep-curl')!;
const squat = moveById('bodyweight-squat')!;
const plank = moveById('forearm-plank')!;

const send = (state: SessionState, event: SessionEvent, muted: CueId[] = []) => reduce(state, event, muted);
const frameEvent = ({ frame, at }: TimedFrame): SessionEvent => ({ type: 'frame', frame, now: at });

/** Sends each frame with its clock; returns the last state and every state along the way. */
function feed(state: SessionState, frames: TimedFrame[], muted: CueId[] = []) {
  const states: SessionState[] = [];
  for (const timed of frames) {
    state = reduce(state, frameEvent(timed), muted);
    states.push(state);
  }
  return { state, states };
}

/** The clock of the frame after the last one. */
const next = (state: SessionState) => state.lastFrameAt! + FRAME_MS;

/** The same frames on a camera clock that starts at `from`; `at`, the screen's clock, stays. */
const captured = (frames: TimedFrame[], from: number) =>
  frames.map(({ frame, at }) => ({ at, frame: { ...frame, timestamp: from + frame.timestamp - frames[0].frame.timestamp } }));

const without = (frames: TimedFrame[], joint: Joint) =>
  frames.map(({ frame, at }) => ({ at, frame: { ...frame, joints: { ...frame.joints, [joint]: undefined } } }));

function nobody(count: number, start: number): TimedFrame[] {
  return Array.from({ length: count }, (_, i) => {
    const at = start + i * FRAME_MS;
    return { at, frame: { timestamp: at, aspectRatio: 0.75, people: 0, joints: {} } };
  });
}

/** Holding still from 0 to 4000 ms: 1 s of Get in frame, then the 3 s countdown. */
function goLive(move: MoveProfile, opts: { side?: Side; goal?: Goal; muted?: CueId[] } = {}) {
  const side = opts.side ?? 'left';
  const still = move.tracker === 'plank' ? plankFrames(4, { side })
    : move.tracker === 'squat' ? squatFrames(0, { lead: 4000 })
      : curlFrames(0, { lead: 4000, side });
  const { state } = feed(startSession(move, side, opts.goal ?? move.goal, true), still, opts.muted);
  expect(state.phase).toBe('live');
  expect(state.lastFrameAt).toBe(4000);
  return state;
}

/** Every rep the tracker alone finds in these frames. */
function repsOf(exercise: Exercise, frames: TimedFrame[], side: Side = 'left') {
  let state = initialTracking();
  const records: RepRecord[] = [];
  const cues: CueId[] = [];
  for (const { frame } of frames) {
    const prior = state;
    state = track(state, exercise, side, frame);
    if (state.reps > prior.reps) records.push(state.lastRep!);
    if (state.cueId) cues.push(state.cueId);
  }
  return { records, cues, holdMs: state.holdMs };
}

describe('synthetic frames', () => {
  it('make real reps, holds and cues through the tracker', () => {
    const plain = repsOf('curl', curlFrames(10));
    expect(plain.records).toEqual(Array(10).fill({ range: 1, cues: [] }));
    expect(plain.cues).toEqual([]);
    expect(repsOf('curl', curlFrames(3, { fast: true })).records.map(r => r.cues)).toEqual([['too-fast'], ['too-fast'], ['too-fast']]);
    expect(repsOf('curl', curlFrames(3, { drift: true })).records.map(r => r.cues)).toEqual([['elbow-drift'], ['elbow-drift'], ['elbow-drift']]);
    expect(repsOf('curl', curlFrames(3, { side: 'right' }), 'right').records).toHaveLength(3);
    expect(repsOf('curl', curlFrames(3, { side: 'right' }), 'left').records).toHaveLength(0);
    expect(repsOf('squat', squatFrames(3)).records).toHaveLength(3);
    expect(repsOf('squat', squatFrames(3, { lead: 4000 })).cues).toEqual([]);
    expect(repsOf('plank', plankFrames(2)).holdMs).toBe(2000);
    expect(repsOf('plank', plankFrames(2, { side: 'right' }), 'right').holdMs).toBe(2000);
    expect(repsOf('plank', plankFrames(1, { hips: 'sag' }))).toMatchObject({ holdMs: 0, cues: Array(9).fill('hips-sag') });
    expect(repsOf('plank', plankFrames(1, { hips: 'high' }))).toMatchObject({ holdMs: 0, cues: Array(9).fill('hips-high') });

    const frames = curlFrames(1, { start: 500 });
    expect(frames.map(f => f.at)).toEqual(frames.map((_, i) => 500 + i * 125));
    expect(frames.every(f => f.frame.timestamp === f.at)).toBe(true);
    expect(crowdFrames(3).map(f => f.frame.people)).toEqual([2, 2, 2]);
    expect(track(initialTracking(), 'curl', 'left', hiddenFrames(1)[0].frame)).toMatchObject({ problem: 'hidden', hidden: ['leftWrist'] });
  });
});

describe('session', () => {
  it('allowed moves ask to frame', () => {
    const ask = startSession(curl, 'left', curl.goal, false);
    expect(ask).toMatchObject({ phase: 'ask', side: 'left', goal: curl.goal, records: [], holdMs: 0, countdown: 3 });
    expect(send(ask, frameEvent(curlFrames(0)[0]))).toBe(ask);
    expect(send(ask, { type: 'tick', now: 10 })).toBe(ask);
    expect(send(ask, { type: 'tap' })).toBe(ask);
    expect(send(ask, { type: 'end', now: 10 })).toBe(ask);
    const frame = send(ask, { type: 'allowed', now: 10 });
    expect(frame.phase).toBe('frame');
    expect(send(frame, { type: 'allowed', now: 20 })).toBe(frame);
    expect(startSession(curl, 'left', curl.goal, true).phase).toBe('frame');
  });

  it('Get in frame waits while held, then needs a fresh second of all checks', () => {
    const still = (from: number, to: number) => captured(curlFrames(0, { start: from, lead: to - from }), 90_000 + from);
    let state = feed(startSession(curl, 'left', curl.goal, true), still(0, 500)).state;
    expect(state.readySince).toBe(0);
    state = send(state, { type: 'hold', held: true });
    expect(state.readySince).toBeUndefined();
    expect(send(state, { type: 'hold', held: true })).toBe(state);
    // The checks keep up, but nothing starts.
    state = feed(state, still(625, 3000)).state;
    state = send(state, { type: 'tick', now: 3100 });
    expect(state).toMatchObject({ phase: 'frame', readySince: undefined });
    expect(state.checks).toEqual({ steady: true, inView: true, light: true, onlyYou: true });
    state = send(state, { type: 'hold', held: false });
    state = feed(state, still(3125, 4000)).state;
    expect(state).toMatchObject({ phase: 'frame', readySince: 3125 });
    state = feed(state, still(4125, 4125)).state;
    expect(state.phase).toBe('countdown');
  });

  it('countdown starts after 1 s of all checks and lasts 3 s', () => {
    // The camera's capture clock runs apart from the screen's: only `now` times the phases.
    const still = (from: number, to: number) => captured(curlFrames(0, { start: from, lead: to - from }), 90_000 + from);
    let state = feed(startSession(curl, 'left', curl.goal, true), still(0, 500)).state;
    expect(state).toMatchObject({ phase: 'frame', readySince: 0, lastFrameAt: 500 });
    expect(state.checks).toEqual({ steady: true, inView: true, light: true, onlyYou: true });

    // Each failing check holds the countdown back and starts the second again.
    state = send(state, frameEvent(crowdFrames(1, { start: 625 })[0]));
    expect(state.checks).toEqual({ steady: true, inView: true, light: true, onlyYou: false });
    expect(state.readySince).toBeUndefined();
    state = send(state, frameEvent(hiddenFrames(1, { start: 750 })[0]));
    expect(state.checks).toMatchObject({ inView: false, onlyYou: true });
    expect(state.readySince).toBeUndefined();
    const [dim] = still(875, 875);
    const joints = Object.fromEntries(Object.entries(dim.frame.joints).map(([name, p]) => [name, { ...p, confidence: 0.55 }]));
    state = send(state, frameEvent({ ...dim, frame: { ...dim.frame, joints } }));
    expect(state.checks).toEqual({ steady: true, inView: true, light: false, onlyYou: true });
    expect(state.readySince).toBeUndefined();
    state = feed(state, still(1000, 1000)).state;
    expect(state.readySince).toBe(1000);
    expect(send(state, { type: 'tick', now: 1749 })).toBe(state);
    state = send(state, { type: 'tick', now: 1750 });
    expect(state.checks.steady).toBe(false);
    expect(state.readySince).toBeUndefined();

    const ready = feed(state, still(2000, 3000));
    expect(ready.states.at(-2)).toMatchObject({ phase: 'frame', readySince: 2000, lastFrameAt: 2875 });
    state = ready.state;
    expect(state).toMatchObject({ phase: 'countdown', countdown: 3, countdownAt: 3000 });
    expect(send(state, { type: 'tick', now: 3999 })).toBe(state);
    state = send(state, { type: 'tick', now: 4000 });
    expect(state.countdown).toBe(2);
    state = feed(state, still(4125, 4875)).state;
    expect(state).toMatchObject({ phase: 'countdown', countdown: 2 });
    state = send(state, { type: 'tick', now: 5000 });
    expect(state).toMatchObject({ phase: 'countdown', countdown: 1 });
    state = send(state, { type: 'tick', now: 5999 });
    expect(state.phase).toBe('countdown');
    state = send(state, { type: 'tick', now: 6000 });
    expect(state.phase).toBe('live');
    expect(state.tracking).toMatchObject({ reps: 0, holdMs: 0, repPeak: 0, repCues: [] });

    // Standing still for the countdown calibrates the squat, so its first rep counts.
    const standing = goLive(squat);
    expect(standing.tracking.baseline).toBeDefined();
    expect(feed(standing, squatFrames(2, { start: 4125, lead: 0 })).state.records).toHaveLength(2);
  });

  it('ten reps end the set', () => {
    const live = goLive(curl);
    const frames = curlFrames(11, { start: next(live) });
    const { state, states } = feed(live, frames);
    const done = states.findIndex(s => s.phase === 'done');
    expect(states[done - 1]).toMatchObject({ phase: 'live', tracking: { reps: 9 } });
    expect(states[done - 1].records).toHaveLength(9);
    expect(states[done]).toMatchObject({ endedAt: frames[done].at, tracking: { reps: 10 } });
    expect(state).toBe(states[done]);
    expect(state.records).toEqual(Array(10).fill({ range: 1, cues: [] }));
  });

  it('a hold ends at the goal seconds', () => {
    const live = goLive(plank, { goal: { type: 'hold', seconds: 5 } });
    const { state, states } = feed(live, plankFrames(6, { start: next(live) }));
    const done = states.findIndex(s => s.phase === 'done');
    expect(states[done - 1]).toMatchObject({ phase: 'live', holdMs: 4875 });
    expect(states[done]).toMatchObject({ holdMs: 5000, endedAt: 4000 + 5000 });
    expect(state).toBe(states[done]);
    expect(resultOf(state)).toMatchObject({ reps: 0, holdSeconds: 5 });
  });

  it('750 ms without frames shows Everything OK?', () => {
    const start = feed(startSession(curl, 'left', curl.goal, true), captured(curlFrames(0, { lead: 4000 }), 70_000)).state;
    const live = feed(start, captured(curlFrames(1, { start: 4125 }), 74_125)).state;
    expect(live).toMatchObject({ phase: 'live', lastFrameAt: 8625 });
    expect(live.records).toHaveLength(1);
    expect(send(live, { type: 'tick', now: 9374 })).toBe(live);
    const checkIn = send(live, { type: 'tick', now: 9375 });
    expect(checkIn.phase).toBe('checkIn');
    expect(send(checkIn, { type: 'tick', now: 20_000 })).toBe(checkIn);
    expect(send(checkIn, { type: 'end', now: 20_000 })).toMatchObject({ phase: 'done', endedAt: 20_000, records: live.records });

    // Stepping back in carries on, and counting picks up again. The camera stayed on, so its clock ran on.
    const back = feed(checkIn, captured(curlFrames(1, { start: 21_000 }), 91_000));
    expect(back.states[0].phase).toBe('live');
    expect(back.state.records).toHaveLength(2);

    // Nobody in frame for 750 ms asks the same.
    const empty = feed(back.state, captured(nobody(7, next(back.state)), back.state.tracking.lastTimestamp! + FRAME_MS));
    expect(empty.states[5].phase).toBe('live');
    expect(empty.states[6].phase).toBe('checkIn');
    expect(empty.state.tracking.problem).toBe('nobody');
  });

  it("hidden joints show the lost state and reps there don't count", () => {
    let state = feed(goLive(curl), curlFrames(1, { start: 4125 })).state;
    expect(state.records).toHaveLength(1);

    // Curl up in view, then lower with the wrist out of sight.
    const rep = curlFrames(1, { start: next(state) });
    let i = 0;
    while (state.tracking.phase !== 'contracted') state = send(state, frameEvent(rep[i++]));
    expect(feed(state, rep.slice(i)).state.records).toHaveLength(2);
    const hidden = feed(state, without(rep.slice(i), 'leftWrist'));
    const firstHidden = rep[i].at;
    hidden.states.forEach((s, k) => expect(s.phase).toBe(rep[i + k].at - firstHidden < 750 ? 'live' : 'lost'));
    state = hidden.state;
    expect(state).toMatchObject({ phase: 'lost', tracking: { reps: 1, problem: 'hidden', hidden: ['leftWrist'] } });
    expect(state.records).toHaveLength(1);
    expect(send(state, { type: 'hurt', area: 'Wrists', now: next(state) })).toMatchObject({ phase: 'done', hurt: 'Wrists', records: state.records });
    // No frames at all for 750 ms asks Everything OK? instead.
    expect(send(state, { type: 'tick', now: state.lastFrameAt! + 749 })).toBe(state);
    expect(send(state, { type: 'tick', now: state.lastFrameAt! + 750 }).phase).toBe('checkIn');

    // Back in view with the arm down: counting starts again, and only a whole rep counts.
    const back = feed(state, curlFrames(1, { start: next(state) }));
    expect(back.states[0]).toMatchObject({ phase: 'live', tracking: { reps: 1 } });
    expect(back.state.records).toHaveLength(2);
  });

  it('two people never add reps', () => {
    const live = goLive(curl);
    const frames = curlFrames(3, { start: next(live) });
    expect(feed(live, frames).state.records).toHaveLength(3);
    const crowded = feed(live, frames.map(({ frame, at }) => ({ at, frame: { ...frame, people: 2 } })));
    expect(crowded.states[5].phase).toBe('live');
    expect(crowded.states[6].phase).toBe('lost');
    expect(crowded.state).toMatchObject({ phase: 'lost', records: [], tracking: { reps: 0, problem: 'crowd' } });
    expect(feed(crowded.state, crowdFrames(16, { start: next(crowded.state) })).state).toMatchObject({ phase: 'lost', records: [] });

    // Get in frame never starts the countdown with two people.
    const framing = feed(startSession(curl, 'left', curl.goal, true), crowdFrames(40)).state;
    expect(framing.phase).toBe('frame');
    expect(framing.checks.onlyYou).toBe(false);
  });

  it('tap pauses, carry on counts down again', () => {
    const live = feed(goLive(curl), curlFrames(2, { start: 4125 })).state;
    expect(live.records).toHaveLength(2);
    const paused = send(live, { type: 'tap' });
    expect(paused).toMatchObject({ phase: 'paused', pausedBy: 'tap', records: live.records });
    expect(send(paused, frameEvent(curlFrames(0, { start: next(live) })[0]))).toBe(paused);
    expect(send(paused, { type: 'tick', now: next(live) + 5000 })).toBe(paused);
    expect(send(paused, { type: 'tap' })).toBe(paused);
    expect(send(paused, { type: 'redo', now: 0 })).toBe(paused);
    expect(send(paused, { type: 'end', now: 20_000 })).toMatchObject({ phase: 'done', endedAt: 20_000, records: live.records });

    const at = 30_000;
    let state = send(paused, { type: 'carryOn', now: at });
    expect(state).toMatchObject({ phase: 'countdown', countdown: 3, countdownAt: at, records: live.records });
    expect(state.pausedBy).toBeUndefined();

    // The camera's clock may restart; a quick curl during the countdown never counts.
    const during = captured(curlFrames(1, { start: at, lead: 0, fast: true }), 1000);
    expect(repsOf('curl', during).records).toHaveLength(1);
    const counting = feed(state, during);
    expect(counting.states[8]).toMatchObject({ phase: 'countdown', countdown: 2 });
    expect(counting.states[16]).toMatchObject({ phase: 'countdown', countdown: 1 });
    state = counting.state;
    expect(state.tracking.reps).toBe(2);
    expect(state.records).toHaveLength(2);
    // Leaving the app mid-countdown and ending there keeps only the counted reps.
    const left = send(send(state, { type: 'background', now: at + 2100 }), { type: 'end', now: at + 9000 });
    expect(resultOf(left)).toMatchObject({ reps: 2, records: live.records, endedAt: at + 9000 });
    state = send(state, { type: 'tick', now: at + 3000 });
    expect(state).toMatchObject({ phase: 'live', tracking: { reps: 2 } });
    state = feed(state, captured(curlFrames(1, { start: at + 3125 }), 4125)).state;
    expect(state).toMatchObject({ phase: 'live', tracking: { reps: 3 } });
    expect(state.records).toHaveLength(3);
  });

  it('backgrounding before the set has anything to keep goes back to Get in frame', () => {
    const fresh = startSession(curl, 'left', curl.goal, true);
    const checking = feed(fresh, curlFrames(0, { lead: 500 })).state;
    expect(checking).toMatchObject({ phase: 'frame', readySince: 0, lastFrameAt: 500 });
    // The phone may have moved: the checks start again from frames seen from now on.
    const again = send(checking, { type: 'background', now: 600 });
    expect(again).toMatchObject({ phase: 'frame', checks: { steady: false, inView: false, light: false, onlyYou: false }, tracking: { reps: 0 } });
    expect(again.readySince).toBeUndefined();
    expect(again.lastFrameAt).toBeUndefined();
    expect(again.pausedAt).toBeUndefined();
    expect(again.pausedBy).toBeUndefined();
    // From the countdown too, and the next countdown waits for a fresh second of checks.
    const counting = feed(fresh, curlFrames(0, { lead: 1500 })).state;
    expect(counting.phase).toBe('countdown');
    const back = send(counting, { type: 'background', now: 1600 });
    expect(back).toMatchObject({ phase: 'frame', checks: { steady: false, inView: false, light: false, onlyYou: false } });
    expect(feed(back, curlFrames(0, { start: 5000, lead: 875 })).state.phase).toBe('frame');
    expect(feed(back, curlFrames(0, { start: 5000, lead: 1000 })).state.phase).toBe('countdown');
    // A plank's countdown with no time held yet.
    const planking = feed(startSession(plank, 'left', plank.goal, true), plankFrames(2)).state;
    expect(send(planking, { type: 'background', now: 2100 }).phase).toBe('frame');

    // With reps, the countdown after Carry on still asks to pick up where you left off.
    const live = feed(goLive(curl), curlFrames(1, { start: 4125 })).state;
    expect(send(send(send(live, { type: 'tap' }), { type: 'carryOn', now: 9000 }), { type: 'background', now: 9100 }).phase).toBe('resume');
    // So does a live set, even before its first rep.
    expect(send(goLive(curl), { type: 'background', now: 4200 }).phase).toBe('resume');
    // The camera stopping by itself always does: only Carry on starts it again.
    expect(send(checking, { type: 'cameraStopped', now: 600 })).toMatchObject({ phase: 'resume', pausedAt: 600, pausedBy: 'background' });
    expect(send(startSession(curl, 'left', curl.goal, false), { type: 'cameraStopped', now: 600 }).phase).toBe('ask');
  });

  it('background then redo starts over', () => {
    expect(send(startSession(curl, 'left', curl.goal, true), { type: 'cameraStopped', now: 5 }).phase).toBe('resume');
    expect(send(startSession(curl, 'left', curl.goal, false), { type: 'background', now: 5 }).phase).toBe('ask');

    const live = feed(goLive(curl), curlFrames(2, { start: 4125 })).state;
    const at = next(live);
    const resume = send(live, { type: 'background', now: at });
    expect(resume).toMatchObject({ phase: 'resume', pausedAt: at, pausedBy: 'background', records: live.records });
    expect(send(resume, { type: 'background', now: at + 10 })).toBe(resume);
    expect(send(resume, { type: 'tap' })).toBe(resume);
    expect(send(resume, { type: 'end', now: at + 60_000 })).toMatchObject({ phase: 'done', endedAt: at + 60_000, records: live.records });

    const redo = send(resume, { type: 'redo', now: at + 60_000 });
    expect(redo).toMatchObject({ phase: 'frame', records: [], holdMs: 0, tracking: { reps: 0, holdMs: 0 } });
    expect(redo.readySince).toBeUndefined();
    expect(redo.pausedAt).toBeUndefined();
    expect(redo.pausedBy).toBeUndefined();
    const again = feed(redo, curlFrames(1, { start: at + 60_000, lead: 4000 })).state;
    expect(again.phase).toBe('live');
    expect(again.records).toHaveLength(1);
  });

  it('carry on after an interruption checks the frame again and keeps the count', () => {
    const live = feed(goLive(curl), curlFrames(2, { start: 4125 })).state;
    const at = next(live);
    const resume = send(live, { type: 'background', now: at });
    // The phone may have moved, so the four checks run again before the countdown.
    const framing = send(resume, { type: 'carryOn', now: at + 60_000 });
    expect(framing).toMatchObject({
      phase: 'frame', records: live.records, tracking: { reps: 2, visible: false },
      checks: { steady: false, inView: false, light: false, onlyYou: false },
    });
    expect(framing.readySince).toBeUndefined();
    // Get in frame draws only frames seen after this.
    expect(framing.lastFrameAt).toBeUndefined();
    expect(framing.pausedAt).toBeUndefined();
    expect(framing.pausedBy).toBeUndefined();
    // Standing still: a second of checks, the countdown, then live with both reps kept.
    const still = captured(curlFrames(0, { start: at + 60_000, lead: 4000 }), 1000);
    const { state, states } = feed(framing, still);
    expect(states.some(s => s.phase === 'countdown')).toBe(true);
    expect(state).toMatchObject({ phase: 'live', tracking: { reps: 2 }, records: live.records });
    // A tap pause still goes straight to the countdown.
    expect(send(send(state, { type: 'tap' }), { type: 'carryOn', now: at + 70_000 })).toMatchObject({ phase: 'countdown', countdownAt: at + 70_000 });
  });

  it('cancel after carry on goes back to paused with the count; before the set has started it does nothing', () => {
    const live = feed(goLive(curl), curlFrames(2, { start: 4125 })).state;
    const at = next(live);
    const counting = send(send(live, { type: 'tap' }), { type: 'carryOn', now: at });
    expect(counting.phase).toBe('countdown');
    const paused = send(counting, { type: 'cancel' });
    expect(paused).toMatchObject({ phase: 'paused', pausedBy: 'tap', records: live.records, tracking: { reps: 2 } });
    const framing = send(send(live, { type: 'background', now: at }), { type: 'carryOn', now: at + 1000 });
    expect(framing.phase).toBe('frame');
    expect(send(framing, { type: 'cancel' })).toMatchObject({ phase: 'paused', pausedBy: 'tap', records: live.records });
    // A hold with time held counts too.
    const held = feed(goLive(plank), plankFrames(2, { start: 4125 })).state;
    expect(send(send(send(held, { type: 'tap' }), { type: 'carryOn', now: 7000 }), { type: 'cancel' }).phase).toBe('paused');

    // Nothing counted yet: the screen leaves instead.
    const fresh = startSession(curl, 'left', curl.goal, true);
    expect(send(fresh, { type: 'cancel' })).toBe(fresh);
    const countdown = feed(fresh, curlFrames(0, { lead: 1500 })).state;
    expect(countdown.phase).toBe('countdown');
    expect(send(countdown, { type: 'cancel' })).toBe(countdown);
    // Only Get in frame and the countdown have Cancel.
    expect(send(live, { type: 'cancel' })).toBe(live);
  });

  it('a muted cue never shows', () => {
    const live = goLive(curl);
    const frames = curlFrames(3, { start: next(live), drift: true });
    expect(feed(live, frames).states.some(s => s.cue?.id === 'elbow-drift')).toBe(true);
    const muted = feed(live, frames, ['elbow-drift']);
    expect(muted.states.every(s => s.cue === undefined)).toBe(true);
    expect(muted.state.records).toHaveLength(3);
  });

  it('a safety cue replaces a shown cue at once', () => {
    const live = goLive(plank);
    let run = feed(live, plankFrames(1, { start: 4125, hips: 'high' }));
    expect(run.state.cue).toEqual({ id: 'hips-high', since: 4125 });
    run = feed(run.state, plankFrames(0, { start: 5250, hips: 'sag' }));
    expect(run.state.cue).toEqual({ id: 'hips-sag', since: 5250 });

    // A form cue waits until the shown one is 2.5 s old.
    run = feed(run.state, plankFrames(3, { start: 5375, hips: 'high' }));
    const atTime = (ms: number) => run.states.find(s => s.lastFrameAt === ms)!;
    expect(atTime(7625).cue).toEqual({ id: 'hips-sag', since: 5250 });
    expect(atTime(7750).cue).toEqual({ id: 'hips-high', since: 7750 });
    expect(run.state.cue).toEqual({ id: 'hips-high', since: 7750 });

    // A shown cue clears 2.5 s after the tracker stops reporting it.
    run = feed(run.state, plankFrames(3, { start: 8500 }));
    expect(atTime(10_750).cue?.id).toBe('hips-high');
    expect(atTime(10_875).cue).toBeUndefined();
  });

  it('a safety cue shows even when muted', () => {
    const muted = ['hips-sag', 'hips-high'];
    const live = goLive(plank, { muted });
    const { states } = feed(live, [...plankFrames(1, { start: 4125, hips: 'sag' }), ...plankFrames(4, { start: 5250, hips: 'high' })], muted);
    expect(states[0].cue).toEqual({ id: 'hips-sag', since: 4125 });
    expect(states.some(s => s.cue?.id === 'hips-high')).toBe(false);
  });

  it('a hold keeps the cues it showed as one record, leaving out muted ones', () => {
    const muted = ['hips-high'];
    const live = goLive(plank, { muted });
    const frames = [...plankFrames(1, { start: 4125, hips: 'high' }), ...plankFrames(1, { start: 5250, hips: 'sag' }), ...plankFrames(1, { start: 6375 })];
    const ended = (state: SessionState) => resultOf(send(state, { type: 'end', now: 7500 }, muted));
    // The range is the last frame's: hips back in line.
    expect(ended(feed(live, frames, muted).state).records).toEqual([{ range: 0.5, cues: ['hips-sag'] }]);
    expect(ended(feed(live, frames).state).records).toEqual([{ range: 0.5, cues: ['hips-high', 'hips-sag'] }]);
    // A clean hold keeps no record, and the countdown's frames never add one.
    const sagged = feed(startSession(plank, 'left', plank.goal, true), [...plankFrames(1), ...plankFrames(2, { start: 1125, hips: 'sag' })]).state;
    expect(sagged).toMatchObject({ phase: 'countdown', tracking: { cueId: 'hips-sag' } });
    const level = feed(sagged, plankFrames(1, { start: 3250 })).state;
    expect(level.phase).toBe('live');
    expect(ended(level).records).toEqual([]);
  });

  it('a duplicate frame never adds a record', () => {
    const live = goLive(curl);
    const frames = curlFrames(1, { start: next(live) });
    const { states } = feed(live, frames);
    const i = states.findIndex(s => s.records.length === 1);
    let state = states[i];
    expect(state.tracking.lastRep).toBeDefined();
    state = send(state, { type: 'frame', frame: frames[i].frame, now: frames[i].at + 50 });
    expect(state.tracking.lastRep).toBeDefined();
    expect(state.records).toHaveLength(1);
    state = send(state, { type: 'frame', frame: frames[i - 1].frame, now: frames[i].at + 100 });
    expect(state.records).toHaveLength(1);
    expect(state.tracking.reps).toBe(1);
  });

  it('resultOf carries records, side, hurt', () => {
    const live = feed(goLive(curl, { side: 'right' }), curlFrames(2, { start: 4125, side: 'right' })).state;
    const at = next(live);
    const hurt = send(live, { type: 'hurt', area: 'Elbows', now: at });
    expect(hurt).toMatchObject({ phase: 'done', hurt: 'Elbows', endedAt: at });
    const result = resultOf(hurt);
    expect(result).toEqual({
      move: 'bicep-curl', side: 'right', goal: { type: 'reps', reps: 10 }, reps: 2,
      records: [{ range: 1, cues: [] }, { range: 1, cues: [] }], endedAt: at, hurt: 'Elbows',
    });
    expect(result).not.toHaveProperty('holdSeconds');

    // A hold keeps whole seconds and no hurt.
    const held = feed(goLive(plank), plankFrames(2, { start: 4125 })).state;
    const ended = send(held, { type: 'end', now: 6250 });
    const hold = resultOf(ended);
    expect(hold).toEqual({ move: 'forearm-plank', side: 'left', goal: { type: 'hold', seconds: 60 }, reps: 0, holdSeconds: 2, records: [], endedAt: 6250 });
    expect(hold).not.toHaveProperty('hurt');
  });
});
