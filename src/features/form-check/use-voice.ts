import { requireOptionalNativeModule } from 'expo';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';

import type { AudioRoute, getPoseCamera } from './pose-camera';
import type { SessionState } from './session';
import type { FormCheckSettings } from './store';
import { createVoice, speaks, type Speaker } from './voice';

/** How long the last line gets before the audio session is let go, if it never reports back. */
const LAST_LINE_MS = 4000;
const QUIET: Speaker = { speak: () => {}, stop: () => {} };

let speech: Speaker | undefined;
/**
 * expo-speech, loaded on first use. A build from before it has no native module: the package
 * still loads, but every call into it throws, so there Axel stays quiet instead. A call that
 * fails anyway ends its line rather than the set.
 */
export function speechSpeaker(): Speaker {
  if (speech) return speech;
  speech = QUIET;
  try {
    if (!requireOptionalNativeModule('ExpoSpeech')) return speech;
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const Speech: typeof import('expo-speech') = require('expo-speech');
    speech = {
      speak: (text, onDone) => {
        try {
          Speech.speak(text, { language: 'en', useApplicationAudioSession: true, onDone, onStopped: onDone, onError: onDone });
        } catch {
          onDone();
        }
      },
      stop: () => {
        try {
          Speech.stop().catch(() => {});
        } catch {
          // Nothing was speaking that could be stopped.
        }
      },
    };
  } catch {
    // No speech in this build: Axel stays quiet.
  }
  return speech;
}

/** Whole seconds left of a hold, rounded up: 3 from 3 s down to just over 2 s. */
const secondsLeftOf = (state: SessionState) =>
  state.goal.type === 'hold' ? Math.ceil((state.goal.seconds * 1000 - state.holdMs) / 1000) : undefined;

/** The set ended by reaching its goal, not by Something hurts or End. */
const reachedGoal = ({ phase, hurt, goal, tracking, holdMs }: SessionState) =>
  phase === 'done' && hurt === undefined && (goal.type === 'reps' ? tracking.reps >= goal.reps : holdMs >= goal.seconds * 1000);

/**
 * Axel's voice for one set. He speaks only while the set is live: a cue as it comes up, each rep's
 * number, and the last 3, 2, 1 of a hold. Reaching the goal he says the last count and 'Set done.'
 * in full; leaving the live set any other way, or the app, or the screen, quiets him at once.
 * While he can be heard in the live set, the audio session is his. Where sound plays is read on
 * mount, on going live and whenever the app comes back.
 */
export function useVoice(state: SessionState, settings: FormCheckSettings, camera: ReturnType<typeof getPoseCamera> | undefined) {
  const [route, setRoute] = useState<AudioRoute>('speaker');
  const voice = useMemo(() => createVoice(speechSpeaker(), settings, route), [settings, route]);
  // A new voice (other settings, headphones in or out) quiets the old one; so does leaving.
  useEffect(() => () => voice.stop(), [voice]);
  const latest = useRef(voice);
  useEffect(() => {
    latest.current = voice;
  }, [voice]);

  // The audio session: taken while Axel can be heard in the live set, let go otherwise.
  const taken = useRef(false);
  const lastLine = useRef<ReturnType<typeof setTimeout>>(undefined);
  const audio = useCallback((on: boolean) => {
    clearTimeout(lastLine.current);
    if (taken.current === on) return;
    taken.current = on;
    camera?.setVoiceActive(on);
  }, [camera]);
  useEffect(() => () => audio(false), [audio]);

  const reads = useRef(0);
  const mounted = useRef(true);
  const readRoute = useCallback(() => {
    const mine = ++reads.current;
    camera?.audioRoute().then(next => {
      if (mounted.current && mine === reads.current) setRoute(next);
    }, () => {});
  }, [camera]);
  useEffect(() => {
    mounted.current = true;
    readRoute();
    const subscription = AppState.addEventListener('change', next => {
      if (next === 'active') return readRoute();
      latest.current.stop();
      audio(false);
    });
    return () => {
      mounted.current = false;
      subscription.remove();
    };
  }, [readRoute, audio]);

  const live = state.phase === 'live';
  const heard = speaks(settings.voice, route);
  const liveNow = useRef(live);
  useEffect(() => {
    liveNow.current = live;
    if (live) readRoute();
  }, [live, readRoute]);
  useEffect(() => {
    if (live) audio(heard);
  }, [live, heard, audio]);

  // Each change of state against the one before it. A new voice alone says nothing again.
  const before = useRef(state);
  useEffect(() => {
    const was = before.current;
    before.current = state;
    if (state === was) return;
    if (state.phase !== 'live') {
      if (was.phase !== 'live') return;
      if (!reachedGoal(state)) {
        voice.stop();
        audio(false);
        return;
      }
      // The last line is said in full; the session is let go once it's over, or 4 s on.
      voice.finish(state.goal, () => audio(false));
      if (taken.current) lastLine.current = setTimeout(() => audio(false), LAST_LINE_MS);
      return;
    }
    // The cue first: a rep landing with it gives way.
    const id = state.cue?.id;
    const cue = id !== undefined && id !== was.cue?.id ? state.move.cues.find(c => c.id === id) : undefined;
    if (cue) voice.cue(cue);
    if (state.goal.type === 'reps' && state.records.length > was.records.length) voice.rep(state.records.length, state.goal.reps);
    const left = secondsLeftOf(state);
    const wasLeft = secondsLeftOf(was);
    if (left !== undefined && wasLeft !== undefined && left < wasLeft && left >= 1 && left <= 3) voice.secondsLeft(left as 3 | 2 | 1);
  }, [state, voice, audio]);

  // Test sounds like the set: the audio session is Axel's for the line, let go once it's over or
  // 4 s on, unless the set has gone live meanwhile and needs it. Nothing is taken when he'd be quiet.
  // Only the latest press lets go: an earlier line, cut off (perhaps by a voice made since, which
  // its own tokens can't see), may report in late.
  const tests = useRef(0);
  const test = useCallback(() => {
    if (!heard) return voice.test();
    const mine = ++tests.current;
    const release = () => {
      if (mine === tests.current && !liveNow.current) audio(false);
    };
    audio(true);
    voice.test(release);
    lastLine.current = setTimeout(release, LAST_LINE_MS);
  }, [voice, heard, audio]);
  return { route, test };
}
