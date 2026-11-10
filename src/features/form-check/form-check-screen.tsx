import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Linking, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/ui/button';
import { colors, fonts, radius, spacing } from '@/constants/theme';

import { getPoseCamera } from './pose-camera';
import { exercises, initialTracking, loseTracking, track, type Exercise, type Side } from './tracking';

export default function FormCheckScreen() {
  const insets = useSafeAreaInsets();
  const [integration] = useState(getPoseCamera);
  const [exercise, setExercise] = useState<Exercise>('squat');
  const [side, setSide] = useState<Side>('left');
  const [preview, setPreview] = useState(false);
  const [running, setRunning] = useState(false);
  const [requesting, setRequesting] = useState(false);
  const [message, setMessage] = useState('');
  const [tracking, setTracking] = useState(initialTracking);
  const live = useRef(false);
  const mounted = useRef(false);
  const focused = useRef(false);
  const permissionRequest = useRef(0);
  const lastReceived = useRef(0);

  const stop = useCallback(() => {
    live.current = false;
    setRunning(false);
    setPreview(false);
    setTracking(state => loseTracking(state, 'Session stopped. Results stay here until you start again.'));
  }, []);

  useFocusEffect(useCallback(() => {
    focused.current = true;
    return () => {
      focused.current = false;
      permissionRequest.current++;
      setRequesting(false);
      stop();
    };
  }, [stop]));

  useEffect(() => {
    mounted.current = true;
    const subscription = AppState.addEventListener('change', state => {
      if (state !== 'active') {
        // The camera permission dialog itself makes iOS inactive. Only a real
        // background transition cancels that pending request.
        if (state === 'background') {
          permissionRequest.current++;
          setRequesting(false);
        }
        stop();
      }
    });
    return () => {
      mounted.current = false;
      live.current = false;
      subscription.remove();
    };
  }, [stop]);

  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => {
      if (Date.now() - lastReceived.current > 750) {
        setTracking(state => state.visible || state.lastTimestamp !== undefined
          ? loseTracking(state, 'Tracking lost — check lighting and camera visibility.') : state);
      }
    }, 250);
    return () => clearInterval(timer);
  }, [running]);

  async function openCamera() {
    if (!integration || requesting) return;
    setRequesting(true);
    setMessage('');
    const request = ++permissionRequest.current;
    try {
      const granted = await integration.requestPermission();
      if (!mounted.current || !focused.current || request !== permissionRequest.current) return;
      if (granted) setPreview(true);
      else setMessage('Camera access is off. Allow Camera in iPhone Settings, then try again.');
    } catch {
      if (mounted.current && request === permissionRequest.current) setMessage('Could not request camera access. Try again or rebuild the app.');
    } finally {
      if (mounted.current && request === permissionRequest.current) setRequesting(false);
    }
  }

  const Camera = integration?.Camera;
  return (
    <ScrollView style={styles.screen} contentContainerStyle={[styles.content, { paddingTop: insets.top + spacing.md }]}>
      <Text style={styles.title}>Form check</Text>
      <Text style={styles.body}>On-device tracking · iPhone first version</Text>
      {!preview && <>
      <View style={styles.options}>
        {(Object.keys(exercises) as Exercise[]).map(key => (
          <Pressable key={key} accessibilityRole="button" accessibilityState={{ selected: exercise === key, disabled: running }} disabled={running}
            style={[styles.choice, exercise === key && styles.selected]}
            onPress={() => { setExercise(key); setTracking(initialTracking()); setMessage(''); }}>
            <Text style={styles.choiceText}>{exercises[key].title}</Text>
          </Pressable>
        ))}
      </View>
      {exercise !== 'squat' && (
        <View style={styles.options}>
          {(['left', 'right'] as Side[]).map(value => (
            <Pressable key={value} accessibilityRole="button" accessibilityState={{ selected: side === value, disabled: running }} disabled={running}
              style={[styles.choice, side === value && styles.selected]}
              onPress={() => { setSide(value); setTracking(initialTracking()); }}>
              <Text style={styles.choiceText}>{value === 'left' ? 'Left' : 'Right'} side toward camera</Text>
            </Pressable>
          ))}
        </View>
      )}
      <View style={styles.card}>
        <Text style={styles.heading}>Phone placement</Text>
        <Text style={styles.body}>{exercises[exercise].placement}</Text>
        <Text style={styles.body}>Prop the phone securely. Use bright, even lighting and keep other people out of view. Preview is mirrored; left/right means your own body. Keep the phone upright throughout.</Text>
      </View>
      </>}
      {preview && <Text style={styles.body}>{exercises[exercise].title}{exercise !== 'squat' ? ` · ${side} side` : ' · front view'} · Keep phone upright</Text>}
      {!integration ? (
        <View style={styles.card}>
          <Text style={styles.heading}>{Platform.OS === 'ios' ? 'New development build required' : 'iPhone tracking only for now'}</Text>
          <Text style={styles.body}>{Platform.OS === 'ios' ? 'Install a development build containing MuvletPose. Expo Go and older Muvlet builds cannot run this detector.' : 'This first detector uses Apple Vision. Android and web tracking are not implemented.'}</Text>
        </View>
      ) : (
        <>
          {preview && Camera ? (
            <Camera style={styles.camera} active={preview}
              onPose={({ nativeEvent }) => {
                if (!live.current) return;
                lastReceived.current = Date.now();
                setTracking(state => track(state, exercise, side, nativeEvent));
              }}
              onStatus={({ nativeEvent }) => { stop(); setMessage(nativeEvent.message); }} />
          ) : <View style={[styles.camera, styles.cameraOff]}><Text style={styles.body}>Camera is off</Text></View>}
          <View style={styles.card}>
            <Text style={styles.metric}>{exercise === 'plank' ? `${(tracking.holdMs / 1000).toFixed(1)} s` : `${tracking.reps} reps`}</Text>
            <Text style={styles.heading}>{running ? tracking.visible ? 'Tracking' : 'Waiting for visibility' : 'Ready when you are'}</Text>
            <Text style={styles.body}>{tracking.cue}</Text>
          </View>
          {!preview ? <Button title={requesting ? 'Requesting access…' : 'Open camera'} disabled={requesting} onPress={openCamera} /> : (
            <>
              {!running && <Button title="Start session" onPress={() => {
                setTracking(initialTracking());
                lastReceived.current = Date.now();
                live.current = true;
                setRunning(true);
              }} />}
              <Button variant="secondary" title={running ? 'Stop session' : 'Close camera'} onPress={stop} />
            </>
          )}
        </>
      )}
      {!!message && <View style={styles.card}><Text accessibilityRole="alert" style={styles.body}>{message}</Text><Button variant="secondary" title="Open iPhone Settings" onPress={() => { void Linking.openSettings().catch(() => setMessage('Open Settings manually and select Muvlet → Camera.')); }} /></View>}
      <Text style={styles.body}>{exercises[exercise].limits} Tracking pauses when joints are hidden; interrupted repetitions are discarded. Plank time includes only qualifying visible frames.</Text>
      <Text style={styles.body}>Video stays on your phone and is never saved or uploaded by this feature. Results are temporary and reset on a new session. These experimental measurements do not assess overall safety or medical correctness.</Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.md, paddingBottom: spacing.xl, gap: spacing.md },
  title: { fontFamily: fonts.heading, fontSize: 32, color: colors.text },
  heading: { fontFamily: fonts.bodyBold, fontSize: 18, color: colors.text },
  body: { fontFamily: fonts.body, fontSize: 15, lineHeight: 22, color: colors.textMuted },
  options: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  choice: { minHeight: 48, justifyContent: 'center', padding: spacing.sm, borderRadius: radius.md, borderWidth: 2, borderColor: colors.border, backgroundColor: colors.surface },
  selected: { borderColor: colors.primary, backgroundColor: colors.surfaceMuted },
  choiceText: { fontFamily: fonts.bodySemiBold, fontSize: 15, color: colors.text },
  card: { padding: spacing.md, borderRadius: radius.lg, backgroundColor: colors.surface, gap: spacing.sm },
  camera: { height: 300, width: '100%', backgroundColor: colors.text, borderRadius: radius.lg, overflow: 'hidden' },
  cameraOff: { height: 100, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surfaceMuted },
  metric: { fontFamily: fonts.heading, fontSize: 36, color: colors.primary },
});
