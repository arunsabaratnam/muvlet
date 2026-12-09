/**
 * Axel's voice during a set, with no React and no clock of its own: the rep count, a cue now and
 * then, the last seconds of a hold, and a test line. What gets said follows the settings and where
 * sound plays; the screen decides when to call it.
 */
import type { Cue, CueId, Goal } from './moves/types';
import type { AudioRoute } from './pose-camera';
import type { FormCheckSettings, VoiceMode } from './store';

/** Says a line out loud; `onDone` runs once it has finished, been stopped or failed. */
export type Speaker = { speak(text: string, onDone: () => void): void; stop(): void };
export type Voice = ReturnType<typeof createVoice>;

export const TEST_LINE = "Hi, it's Axel. This is how loud I'll be.";
/** A cue said this recently isn't said again. */
const REPEAT_MS = 6000;

/** Headphones-only with no headphones in: Axel stays quiet, and Test asks for them instead. */
export function needsHeadphones(voice: VoiceMode, route: AudioRoute) {
  return voice === 'headphones' && route === 'speaker';
}

/** Axel speaks on this route: his voice is on, and headphones-only has headphones. */
export function speaks(voice: VoiceMode, route: AudioRoute) {
  return voice !== 'off' && !needsHeadphones(voice, route);
}

export function createVoice(speaker: Speaker, settings: FormCheckSettings, route: AudioRoute) {
  const silent = !speaks(settings.voice, route);
  // What is speaking now. Each line has its own token, so a stopped line reporting in late
  // can't clear the one that replaced it, nor report its own end: the newer line does that.
  let speaking: { kind: 'cue' | 'count'; token: number } | undefined;
  let tokens = 0;
  const said = new Map<CueId, number>();

  const say = (kind: 'cue' | 'count', text: string, after?: () => void) => {
    const token = ++tokens;
    speaking = { kind, token };
    speaker.speak(text, () => {
      if (speaking?.token === token) speaking = undefined;
      // Said, stopped or failed; but not replaced by a newer line.
      if (token === tokens) after?.();
    });
  };
  // A number gives way to a cue: dropped while one is speaking.
  const count = (text: string) => {
    if (silent || speaking?.kind === 'cue') return;
    say('count', text);
  };
  // A cue (or the test line, or the last line) cuts off whatever is speaking.
  const interrupt = (text: string, after?: () => void) => {
    if (speaking) speaker.stop();
    say('cue', text, after);
  };

  return {
    /** Says the rep's number, when counting out loud. */
    rep(n: number, goal: number) {
      if (settings.countAloud && n >= 1 && n <= goal) count(String(n));
    },
    /** Says the cue, unless it's muted (safety cues never are) or was said in the last 6 s. */
    cue(cue: Cue, now: number = Date.now()) {
      if (silent || (!cue.safety && settings.mutedCues.includes(cue.id))) return;
      const last = said.get(cue.id);
      if (last !== undefined && now - last < REPEAT_MS) return;
      said.set(cue.id, now);
      interrupt(cue.text);
    },
    /** 3, 2, 1 as a hold ends, when the last seconds are on. */
    secondsLeft(n: 3 | 2 | 1) {
      if (settings.lastSeconds) count(String(n));
    },
    /**
     * Says the test line; `onDone` runs once it has been said or stopped (not if a newer line
     * replaced it), or at once if Axel is quiet.
     */
    test(onDone?: () => void) {
      if (silent) return onDone?.();
      interrupt(TEST_LINE, onDone);
    },
    /**
     * The set reached its goal: the last count (when counting out loud) and 'Set done.', or
     * 'Time. Set done.' for a hold. `onDone` runs once it has been said or stopped (not if a newer
     * line replaced it), or at once if Axel is quiet.
     */
    finish(goal: Goal, onDone: () => void) {
      if (silent) return onDone();
      const last = goal.type === 'hold' ? 'Time.' : settings.countAloud ? `${goal.reps}.` : undefined;
      interrupt([last, 'Set done.'].filter(Boolean).join(' '), onDone);
    },
    stop() {
      speaking = undefined;
      speaker.stop();
    },
  };
}
