import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';

import type { AudioRoute, getPoseCamera } from './pose-camera';
import type { SessionState } from './session';
import type { FormCheckSettings } from './store';
import { createVoice, type Speaker } from './voice';

let speech: Speaker | undefined;
/**
 * expo-speech, loaded on first use: a build from before it has no native module and would throw
 * on import, so there Axel stays quiet instead.
 */
function speechSpeaker(): Speaker {
  if (speech) return speech;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const Speech: typeof import('expo-speech') = require('expo-speech');
    speech = {
      speak: (text, onDone) => Speech.speak(text, { language: 'en', onDone, onStopped: onDone, onError: onDone }),
      stop: () => {
        Speech.stop().catch(() => {});
      },
    };
  } catch {
    speech = { speak: () => {}, stop: () => {} };
  }
  return speech;
}

/** Whole seconds left of a hold, rounded up: 3 from 3 s down to just over 2 s. */
const secondsLeftOf = (state: SessionState) =>
  state.goal.type === 'hold' ? Math.ceil((state.goal.seconds * 1000 - state.holdMs) / 1000) : undefined;

/**
 * Axel's voice for one set. He speaks only while the set is live: a cue as it comes up, each rep's
 * number, and the last 3, 2, 1 of a hold. Leaving the live set, the app or the screen quiets him
 * at once. Where sound plays is read on mount and whenever the app comes back.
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

  useEffect(() => {
    let gone = false;
    let reads = 0;
    const read = () => {
      const mine = ++reads;
      camera?.audioRoute().then(next => {
        if (!gone && mine === reads) setRoute(next);
      }, () => {});
    };
    read();
    const subscription = AppState.addEventListener('change', next => {
      if (next === 'active') read();
      else latest.current.stop();
    });
    return () => {
      gone = true;
      subscription.remove();
    };
  }, [camera]);

  // Each change of state against the one before it. A new voice alone says nothing again.
  const before = useRef(state);
  useEffect(() => {
    const was = before.current;
    before.current = state;
    if (state === was) return;
    if (state.phase !== 'live') {
      if (was.phase === 'live') voice.stop();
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
  }, [state, voice]);

  const test = useCallback(() => voice.test(), [voice]);
  return { route, test };
}
