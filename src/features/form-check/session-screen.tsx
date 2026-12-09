import { Redirect, router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, AppState, StyleSheet } from 'react-native';

import { startDevFeed } from './dev-feed';
import type { Goal, MoveProfile } from './moves/types';
import { getPoseCamera } from './pose-camera';
import { useRouteMove } from './route-move';
import { isEmpty, reduce, resultOf, startSession, type Phase, type SessionEvent } from './session';
import { CameraAsk } from './session/camera-ask';
import { CheckIn } from './session/check-in';
import { Countdown } from './session/countdown';
import { GetInFrame } from './session/get-in-frame';
import { LiveSet } from './session/live-set';
import { Lost } from './session/lost';
import { Paused } from './session/paused';
import { Resume } from './session/resume';
import { SetDone, SUMMARY_AFTER_MS } from './session/set-done';
import { useFormCheck } from './store';
import type { PoseFrame, Side } from './tracking';
import { useVoice } from './use-voice';

type Camera = ReturnType<typeof getPoseCamera>;

/** The camera runs in these phases and in no others, so leaving one stops it and entering one restarts it. */
const CAMERA_PHASES: Phase[] = ['frame', 'countdown', 'live', 'checkIn', 'lost'];
const TICK_MS = 250;
/** A goal from the route, or the profile's when it is missing or not a whole number in range. */
function goalOf(move: MoveProfile, param?: string): Goal {
  const n = Number(param);
  const ok = param !== undefined && Number.isInteger(n) && n >= move.goalMin && n <= move.goalMax;
  if (move.goal.type === 'hold') return { type: 'hold', seconds: ok ? n : move.goal.seconds };
  return { type: 'reps', reps: ok ? n : move.goal.reps };
}

/** One form check set: asks for the camera, gets you in frame, counts down, then runs the set. */
export function SessionScreen({ camera }: { camera?: Camera }) {
  const move = useRouteMove();
  if (!move) return <Redirect href="/form-check" />;
  if (move.support === 'guide') return <Redirect href={`/form-check/guide/${move.id}`} />;
  return <Session move={move} camera={camera} />;
}

function Session({ move, camera: given }: { move: MoveProfile; camera?: Camera }) {
  const params = useLocalSearchParams<{ side?: string; goal?: string; demo?: string }>();
  const store = useFormCheck();
  const { settings } = store;
  const [camera] = useState(() => (given === undefined ? getPoseCamera() : given));
  const demo = __DEV__ && params.demo === '1';
  const side: Side = params.side === 'right' ? 'right' : 'left';
  const [goal] = useState(() => goalOf(move, params.goal));
  const goalNumber = goal.type === 'hold' ? goal.seconds : goal.reps;
  // Read once: after a refused prompt iOS says denied, and the ask already went to the guide.
  const [permission] = useState(() => (demo ? 'granted' : camera?.permissionStatus()));
  const [initial] = useState(() => startSession(move, side, goal, permission === 'granted'));
  const muted = useRef(settings.mutedCues);
  useEffect(() => {
    muted.current = settings.mutedCues;
  }, [settings.mutedCues]);
  const [state, setState] = useState(initial);
  const dispatch = useCallback((event: SessionEvent) => setState(current => reduce(current, event, muted.current)), []);
  const { phase } = state;
  const voice = useVoice(state, settings, camera);
  // iOS stops the camera when the app or this screen goes away and never starts it again, so it's
  // off while away and mounts afresh on the way back.
  const [appAway, setAppAway] = useState(false);
  const [screenAway, setScreenAway] = useState(false);
  const cameraOn = CAMERA_PHASES.includes(phase) && !appAway && !screenAway;
  const [seen, setSeen] = useState<{ frame: PoseFrame; at: number }>();
  const [asking, setAsking] = useState(false);
  const [askFailed, setAskFailed] = useState(false);
  const mounted = useRef(false);
  const focused = useRef(false);
  /** Set on the way out, so the blur as the screen slides away doesn't pause the set on screen. */
  const leaving = useRef(false);
  const request = useRef(0);

  const toGuide = useCallback((cameraOff: boolean) => router.replace({
    pathname: '/form-check/guide/[move]',
    params: { move: move.id, ...(cameraOff ? { camera: 'off' } : {}) },
  }), [move.id]);

  // No camera here, or no permission: the guide, with its camera banner.
  const noCamera = !demo && (!camera || permission === 'denied' || permission === 'restricted');
  useEffect(() => {
    if (noCamera) toGuide(true);
  }, [noCamera, toGuide]);

  const frame = useCallback((poseFrame: PoseFrame) => {
    const now = Date.now();
    setSeen({ frame: poseFrame, at: now });
    dispatch({ type: 'frame', frame: poseFrame, now });
  }, [dispatch]);

  useFocusEffect(useCallback(() => {
    focused.current = true;
    setScreenAway(false);
    return () => {
      focused.current = false;
      setScreenAway(true);
      request.current++;
      setAsking(false);
      if (!leaving.current) dispatch({ type: 'background', now: Date.now() });
    };
  }, [dispatch]));

  useEffect(() => {
    mounted.current = true;
    const subscription = AppState.addEventListener('change', next => {
      setAppAway(next !== 'active');
      if (next === 'active') return;
      // The camera permission prompt itself makes iOS inactive. Only a real background cancels it.
      if (next === 'background') {
        request.current++;
        setAsking(false);
      }
      dispatch({ type: 'background', now: Date.now() });
    });
    return () => {
      mounted.current = false;
      subscription.remove();
    };
  }, [dispatch]);

  useEffect(() => {
    if (!cameraOn) return;
    const timer = setInterval(() => dispatch({ type: 'tick', now: Date.now() }), TICK_MS);
    return () => clearInterval(timer);
  }, [cameraOn, dispatch]);

  useEffect(() => {
    if (!demo || !cameraOn) return;
    return startDevFeed(move, frame, side);
  }, [demo, cameraOn, move, side, frame]);

  // The store's functions change with every save; the hand-off below uses the latest.
  const latestStore = useRef(store);
  useEffect(() => {
    latestStore.current = store;
  });

  // A finished set is kept the moment it ends, so leaving during Set done can't lose it; the
  // summary opens after the moment on Set done, or at once after something hurt. A done state
  // never changes, so it saves once. An empty set is never kept unless something hurt (Paused
  // and Resume offer Leave without saving instead).
  const done = phase === 'done' ? state : undefined;
  const saved = useRef(false);
  useEffect(() => {
    if (!done) return;
    const hurt = done.hurt !== undefined;
    if (!saved.current && (hurt || !isEmpty(done))) {
      saved.current = true;
      const result = { ...resultOf(done), id: `${move.id}-${done.endedAt}` };
      const { setPending, saveResult } = latestStore.current;
      setPending(result);
      saveResult(result).catch(() => Alert.alert("Couldn't save that", 'Your set is still shown.'));
    }
    const timer = setTimeout(
      () => router.replace({ pathname: '/form-check/summary/[move]', params: { move: move.id } }),
      hurt ? 0 : SUMMARY_AFTER_MS,
    );
    return () => clearTimeout(timer);
  }, [done, move.id]);

  const pause = useCallback(() => dispatch({ type: 'tap' }), [dispatch]);
  const carryOn = useCallback(() => {
    // The outline from before the pause is out of date.
    setSeen(undefined);
    dispatch({ type: 'carryOn', now: Date.now() });
  }, [dispatch]);
  const end = useCallback(() => dispatch({ type: 'end', now: Date.now() }), [dispatch]);
  const hurt = useCallback((area: string) => dispatch({ type: 'hurt', area, now: Date.now() }), [dispatch]);
  const redo = useCallback(() => dispatch({ type: 'redo', now: Date.now() }), [dispatch]);
  const hold = useCallback((held: boolean) => dispatch({ type: 'hold', held }), [dispatch]);

  async function ask() {
    if (!camera || asking) return;
    setAsking(true);
    setAskFailed(false);
    const mine = ++request.current;
    try {
      const granted = await camera.requestPermission();
      if (!mounted.current || !focused.current || mine !== request.current) return;
      if (granted) dispatch({ type: 'allowed', now: Date.now() });
      else toGuide(true);
    } catch {
      if (mounted.current && mine === request.current) setAskFailed(true);
    } finally {
      if (mounted.current && mine === request.current) setAsking(false);
    }
  }

  if (noCamera) return null;
  const Camera = !demo && cameraOn ? camera?.Camera : undefined;
  const leave = () => {
    leaving.current = true;
    router.back();
  };
  // Mid-set (Carry on brought it here), Cancel goes back to Paused so the reps aren't lost.
  const cancel = () => (isEmpty(state) ? leave() : dispatch({ type: 'cancel' }));
  return (
    <>
      {phase === 'ask' && <CameraAsk asking={asking} error={askFailed} onAsk={ask} onGuide={() => toGuide(false)} onBack={leave} />}
      {phase === 'frame' && (
        <GetInFrame move={move} side={side} goal={goalNumber} checks={state.checks} onCancel={cancel}
          route={voice.route} onTest={voice.test} onHold={hold}
          frame={seen && seen.at === state.lastFrameAt ? seen.frame : undefined} />
      )}
      {phase === 'countdown' && <Countdown move={move} count={state.countdown} onCancel={cancel} />}
      {phase === 'live' && <LiveSet state={state} frame={seen?.frame} muted={settings.mutedCues} onPause={pause} />}
      {phase === 'lost' && <Lost state={state} frame={seen?.frame} onPause={pause} />}
      {phase === 'checkIn' && <CheckIn state={state} onPause={pause} />}
      {phase === 'paused' && <Paused state={state} muted={settings.mutedCues} onCarryOn={carryOn} onEnd={end} onLeave={leave} onHurt={hurt} />}
      {phase === 'resume' && <Resume state={state} onCarryOn={carryOn} onEnd={end} onLeave={leave} onRedo={redo} />}
      {/* After something hurt, no celebration: the summary opens straight away. */}
      {phase === 'done' && state.hurt === undefined && <SetDone state={state} muted={settings.mutedCues} />}
      {Camera ? (
        <Camera style={styles.camera} active
          onPose={({ nativeEvent }) => frame(nativeEvent)}
          onStatus={() => dispatch({ type: 'cameraStopped', now: Date.now() })} />
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  camera: { position: 'absolute', width: 1, height: 1, opacity: 0 },
});
