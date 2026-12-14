import { SAFETY, TRACKER_CUES } from '../tracking';
import { MOVES, moveById, todaysMoves } from './profiles';
import type { FigureJoint, Pose } from './types';

const JOINTS: FigureJoint[] = [
  'head', 'neck', 'shoulderL', 'shoulderR', 'elbowL', 'elbowR', 'wristL', 'wristR',
  'hipL', 'hipR', 'kneeL', 'kneeR', 'ankleL', 'ankleR', 'toeL', 'toeR',
];
const AREAS = ['Knees', 'Lower back', 'Shoulders', 'Wrists', 'Neck', 'Hips', 'Elbows', 'Ankles'];

const posesOf = (move: (typeof MOVES)[number]): Pose[] => [
  ...move.keyPoses,
  move.placement.dont.pose,
  move.placement.do.pose,
];

describe('move profiles', () => {
  it('every move has a unique id and resolves through moveById', () => {
    expect(new Set(MOVES.map((m) => m.id)).size).toBe(MOVES.length);
    expect(MOVES).toHaveLength(8);
    for (const move of MOVES) expect(moveById(move.id)).toBe(move);
    expect(moveById('nope')).toBeUndefined();
  });

  it('tracked moves have a tracker and no guide; guide moves have guide content and no tracker', () => {
    for (const move of MOVES) {
      if (move.support === 'guide') {
        expect(move.tracker).toBeUndefined();
        expect(move.guide?.why).toBeTruthy();
        expect(move.guide?.setUp.length).toBeGreaterThan(0);
        expect(move.guide?.feel).toBeTruthy();
        expect(move.guide?.check.length).toBeGreaterThan(0);
      } else {
        expect(move.tracker).toBeDefined();
        expect(move.guide).toBeUndefined();
      }
    }
  });

  it('every key pose and placement pose uses only known joints, all inside 0–1', () => {
    for (const move of MOVES) {
      for (const pose of posesOf(move)) {
        for (const [joint, [x, y]] of Object.entries(pose.joints)) {
          expect(JOINTS).toContain(joint);
          expect(x).toBeGreaterThanOrEqual(0);
          expect(x).toBeLessThanOrEqual(1);
          expect(y).toBeGreaterThanOrEqual(0);
          expect(y).toBeLessThanOrEqual(1);
        }
      }
    }
  });

  it('every cue says what Axel saw and what a clean set sounds like', () => {
    for (const move of MOVES) {
      for (const cue of move.cues) {
        expect(cue.seen.trim()).toBeTruthy();
        expect(cue.clean.trim()).toBeTruthy();
        // They open and close sentences on Paused and in the summary.
        expect(cue.seen).not.toMatch(/\.$/);
        expect(cue.clean).not.toMatch(/\.$/);
      }
    }
    const curl = moveById('bicep-curl')!;
    expect(curl.cues.map((c) => [c.seen, c.clean])).toEqual([
      ['Elbow drifted forward', 'Elbow stayed by your side'],
      ['Torso swung', 'Torso stayed still'],
      ['Lowered too fast', 'Lowered slowly'],
    ]);
  });

  it('every cue a tracker can report is in its move, and the safety cues are the ones tracking puts first', () => {
    for (const move of MOVES) {
      if (!move.tracker) {
        expect(move.cues).toEqual([]);
        continue;
      }
      // Both ways: no cue the screen can't name, and no switch for a cue that never comes up.
      expect(new Set(move.cues.map((c) => c.id))).toEqual(new Set(TRACKER_CUES[move.tracker]));
    }
    const safety = MOVES.flatMap((m) => m.cues.filter((c) => c.safety).map((c) => c.id));
    expect(new Set(SAFETY)).toEqual(new Set(safety));
    expect(SAFETY).toHaveLength(safety.length);
  });

  it("every move's area is one of the onboarding body areas", () => {
    for (const move of MOVES) if (move.area) expect(AREAS).toContain(move.area);
  });

  it('todaysMoves() keeps the workout’s exercises Form check has, in order, with their detail', () => {
    const today = todaysMoves(['lateral-raise', 'leg-press', 'dumbbell-bench-press'], {
      'lateral-raise': '3 × 12–15',
      'leg-press': '3 × 10–12',
      'dumbbell-bench-press': '3 × 8–12',
    });
    expect(today).toEqual([
      { move: moveById('lateral-raise'), detail: '3 × 12–15' },
      { move: moveById('dumbbell-bench-press'), detail: '3 × 8–12' },
    ]);
    expect(todaysMoves(['dumbbell-bench-press', 'leg-press'], { 'dumbbell-bench-press': '3 × 8–12' })).toEqual([
      { move: moveById('dumbbell-bench-press'), detail: '3 × 8–12' },
    ]);
  });
});
