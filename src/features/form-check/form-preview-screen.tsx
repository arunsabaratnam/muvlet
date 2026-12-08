import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, { cancelAnimation, Easing, FadeInDown, SlideInDown, SlideOutDown, useAnimatedProps, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming, withSequence, withDelay, type SharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Defs, G, LinearGradient, Path, Rect, Stop } from 'react-native-svg';

import { coachColors, colors, fonts, radius, spacing } from '@/constants/theme';
import { Wheel } from '@/features/onboarding/wheel-sheet';
import { Coach, type CoachHandle } from '@/features/welcome/coach';

import { moves, type Move, type Cue } from './form-preview-data';

type Stage = 'setup' | 'session' | 'recap';
const SHEET_ENTER = SlideInDown.duration(380).easing(Easing.out(Easing.cubic));
const SHEET_EXIT = SlideOutDown.duration(380).easing(Easing.in(Easing.cubic));
const REP_ENTER = FadeInDown.duration(200).withInitialValues({ opacity: 0.6, transform: [{ translateY: 3 }] });
const RECAP_ENTER = FadeInDown.duration(230).withInitialValues({ opacity: 0.55, transform: [{ translateY: 9 }] });
const MOVE_KEYS = Object.keys(moves) as Move[];
const HOLD_STEP = 5;
const formatTime = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
const HOLD_MINUTES = Array.from({ length: 120 }, (_, value) => String(value));
const HOLD_SECONDS = Array.from({ length: 60 }, (_, value) => String(value).padStart(2, '0'));

const AnimatedPath = Animated.createAnimatedComponent(Path);
const AnimatedCircle = Animated.createAnimatedComponent(Circle);

// An alternate drawing for each move. Keep its path commands in the same order as the resting pose.
const poseEnds = {
  squat: { head: [92, 23], body: 'M92 31 V38 M74 41 Q92 35 110 41 M92 40 V68 M82 68 H102', limbs: 'M74 41 L69 57 L84 50 M110 41 L115 57 L100 50 M82 68 L77 98 L74 126 H60 M102 68 L107 98 L110 126 H124', weights: [[92, 50, 0]] },
  curl: { head: [91, 33], body: 'M90 41 L88 49 L89 83', limbs: 'M88 49 L90 75 L92 96 M89 83 L92 104 L91 126 H104', weights: [[93, 97, 0]] },
  plank: { head: [38, 81], body: 'M45 84 L55 87 L92 93', limbs: 'M55 87 L56 123 H32 M92 93 L122 102 L151 111 L157 125 H149', weights: [] },
  pushup: { head: [37, 73], body: 'M45 73 L55 74 L92 89', limbs: 'M55 74 L59 98 L70 123 H59 M92 89 L122 102 L152 113 L158 125 H150', weights: [] },
  lunge: { head: [90, 24], body: 'M91 32 L93 40 L91 72', limbs: 'M93 40 L84 56 L91 65 M91 72 L69 92 L64 125 H49 M91 72 L116 99 L138 114 L145 125', weights: [] },
  raise: { head: [92, 33], body: 'M92 41 V49 M76 52 Q92 46 108 52 M92 50 V84 M82 84 H102', limbs: 'M76 52 L71 69 L69 85 M108 52 L113 69 L115 85 M82 84 L78 105 L76 125 H64 M102 84 L106 105 L108 125 H120', weights: [[69, 86, -12], [115, 86, 12]] },
} satisfies Record<Move, { head: [number, number]; body: string; limbs: string; weights: [number, number, number][] }>;

function MovingPath({ start, end, progress }: { start: string; end: string; progress: SharedValue<number> }) {
  const parts = start.split(/(-?\d+(?:\.\d+)?)/);
  const target = (end.match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number);
  const animatedProps = useAnimatedProps(() => ({
    d: parts.map((part, index) => index % 2 === 0 ? part : Number(part) + (target[(index - 1) / 2] - Number(part)) * progress.value).join(''),
  }));
  return <AnimatedPath d={start} animatedProps={animatedProps} />;
}

function MovingWeight({ start, end, progress }: {
  start: readonly [number, number, number]; end: readonly [number, number, number]; progress: SharedValue<number>;
}) {
  return <MovingPath progress={progress}
    start={`M${start[0] - 9} ${start[1]}h18 M${start[0] - 9} ${start[1] - 4}v8 M${start[0] + 9} ${start[1] - 4}v8`}
    end={`M${end[0] - 9} ${end[1]}h18 M${end[0] - 9} ${end[1] - 4}v8 M${end[0] + 9} ${end[1] - 4}v8`} />;
}

function AnimatedExercise({ move }: { move: Move }) {
  const pose = moves[move].pose;
  const end = poseEnds[move];
  const reduceMotion = useReducedMotion();
  const progress = useSharedValue(0);
  useEffect(() => {
    progress.value = 0;
    if (!reduceMotion) {
      const motion = { duration: 660, easing: Easing.inOut(Easing.cubic) };
      progress.value = withDelay(150, withSequence(withTiming(1, motion), withTiming(0, motion)));
    }
    return () => cancelAnimation(progress);
  }, [move, progress, reduceMotion]);
  const head = useAnimatedProps(() => ({
    cx: pose.head[0] + (end.head[0] - pose.head[0]) * progress.value,
    cy: pose.head[1] + (end.head[1] - pose.head[1]) * progress.value,
  }));
  return (
    <Svg width="100%" height="100%" viewBox="16 12 161 121" accessible={false}>
      <Path d={`M22 ${pose.floor}H174`} stroke={colors.primary} opacity={0.24} strokeWidth={1.5} />
      <G stroke={colors.primaryPressed} strokeWidth={3.5} strokeLinecap="round" strokeLinejoin="round" fill="none">
        <AnimatedCircle cx={pose.head[0]} cy={pose.head[1]} r={8} animatedProps={head} />
        <MovingPath start={pose.body} end={end.body} progress={progress} />
        <MovingPath start={pose.limbs} end={end.limbs} progress={progress} />
        {pose.weights.map((weight, index) => <MovingWeight key={index} start={weight} end={end.weights[index]} progress={progress} />)}
      </G>
    </Svg>
  );
}

function CameraWash() {
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Svg width="100%" height="100%" accessible={false}>
        <Defs>
          <LinearGradient id="wash" x1="0%" y1="0%" x2="100%" y2="100%">
            <Stop offset="0.25" stopColor={colors.background} />
            <Stop offset="1" stopColor={coachColors.rex.wash} />
          </LinearGradient>
        </Defs>
        <Rect x="-1%" y="-1%" width="102%" height="102%" fill="url(#wash)" />
      </Svg>
    </View>
  );
}

function PreviewButton({ title, onPress, disabled = false, secondary = false }: {
  title: string; onPress: () => void; disabled?: boolean; secondary?: boolean;
}) {
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ disabled }} disabled={disabled} onPress={onPress}
      style={({ pressed }) => [styles.action, secondary && styles.secondaryAction, disabled && styles.disabledAction, pressed && styles.pressed]}>
      <Text style={[styles.actionLabel, (secondary || disabled) && styles.secondaryLabel]}>{title}</Text>
    </Pressable>
  );
}

function GoalIcon({ minus }: { minus: boolean }) {
  return (
    <Svg width={22} height={22} viewBox="0 0 24 24" accessible={false}>
      <Path d={minus ? 'M5 12H19' : 'M5 12H19 M12 5V19'} fill="none"
        stroke={colors.primaryPressed} strokeWidth={3.8} strokeLinecap="round" />
    </Svg>
  );
}

function RecapHold({ seconds }: { seconds: number }) {
  const reduceMotion = useReducedMotion();
  const [display, setDisplay] = useState(0);
  useEffect(() => {
    if (reduceMotion || seconds === 0) return;
    let frame = 0;
    let start: number | undefined;
    const update = (now: number) => {
      start ??= now;
      const progress = Math.min(1, (now - start) / 650);
      setDisplay(Math.floor(seconds * progress));
      if (progress < 1) frame = requestAnimationFrame(update);
    };
    frame = requestAnimationFrame(update);
    return () => cancelAnimationFrame(frame);
  }, [reduceMotion, seconds]);
  return (
    <Text accessibilityLabel={`${formatTime(seconds)} hold`} style={styles.total}>
      {formatTime(reduceMotion ? seconds : display)} hold
    </Text>
  );
}

function LivePose({ move, cue }: { move: Move; cue: Cue }) {
  const { pose } = moves[move];
  const joints: Record<string, readonly (readonly [number, number])[]> = pose.joints;
  const tint = cue.positive ? coachColors.sage.shade : coachColors.axel.shade;
  return (
    <Svg width="100%" height="100%" viewBox="0 0 184 154" accessible={false}>
      <Path d="M10 31V13h18m128 0h18v18M10 120v18h18m128 0h18v-18" stroke={colors.primary} opacity={0.48} strokeWidth={2} fill="none" />
      <Path d={`M22 ${pose.floor}H174`} stroke={colors.primary} opacity={0.24} strokeWidth={1.5} />
      <G stroke={colors.primaryPressed} strokeWidth={3.5} strokeLinecap="round" strokeLinejoin="round" fill="none">
        <Circle cx={pose.head[0]} cy={pose.head[1]} r={8} />
        <Path d={pose.body} />
        <Path d={pose.limbs} />
        {pose.weights.map(([x, y, angle], index) => (
          <G key={index} transform={`translate(${x} ${y}) rotate(${angle})`} strokeWidth={2}>
            <Path d="M-6 0H6" />
            <Path d="M-10 -4h4v8h-4z M6 -4h4v8H6z" fill={colors.primaryPressed} />
          </G>
        ))}
      </G>
      {(joints[cue.joint] ?? []).map(([x, y]) => (
        <Circle key={`${x}-${y}`} cx={x} cy={y} r={5.5} fill={cue.positive ? coachColors.sage.wash : coachColors.axel.wash} stroke={tint} strokeWidth={2} />
      ))}
    </Svg>
  );
}

function SessionCoach({ name, moment }: { name: 'rex' | 'sage' | 'axel'; moment?: number }) {
  const coach = useRef<CoachHandle>(null);
  const reduceMotion = useReducedMotion();
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const character = coach.current;
    if (!ready || reduceMotion || !character) return;
    if (moment === undefined) {
      character.play('wave');
      const loop = setInterval(() => character.play('wave'), 4200);
      return () => clearInterval(loop);
    }
    character.play('nod');
  }, [moment, ready, reduceMotion]);
  return <Coach name={name} ref={coach} onReady={() => setReady(true)} style={moment === undefined ? styles.coach : styles.liveCoach} />;
}

function CoachingBubble({ cue, moment }: { cue: Cue; moment: number }) {
  const reduceMotion = useReducedMotion();
  const progress = useSharedValue(reduceMotion ? 1 : 0);
  const tone = cue.positive ? feedbackTones.good : feedbackTones.improve;

  useEffect(() => {
    progress.value = reduceMotion ? 1 : 0;
    if (!reduceMotion) {
      progress.value = withTiming(1, { duration: 460, easing: Easing.bezier(0.25, 0.1, 0.25, 1) });
    }
    return () => cancelAnimation(progress);
  }, [moment, progress, reduceMotion]);

  const appearance = useAnimatedStyle(() => ({
    opacity: Math.min(1, progress.value * 2.5),
    transform: [{ scale: 0.15 + progress.value * 0.85 }],
  }));

  return (
    <Animated.View style={[styles.cueCopy, appearance]}>
      <View accessibilityLiveRegion="polite" style={[styles.card, styles.cue, tone]}>
        <Text style={[styles.small, cue.positive ? styles.goodInk : styles.improveInk]}>{cue.positive ? 'Good form' : 'Form correction'}</Text>
        <Text style={styles.cueTitle}>{cue.title}</Text>
        <Text style={styles.cueBody}>{cue.detail}</Text>
      </View>
      <Svg pointerEvents="none" accessible={false} width={24} height={24} viewBox="0 0 24 24" style={styles.bubbleTail}>
        <Path d="M0 2 Q9 8 23 11 Q13 17 0 22" stroke={tone.borderColor} fill={tone.backgroundColor} strokeWidth={2} />
      </Svg>
    </Animated.View>
  );
}

export default function FormPreviewScreen() {
  const insets = useSafeAreaInsets();
  const reduceMotion = useReducedMotion();
  const [stage, setStage] = useState<Stage>('setup');
  const [move, setMove] = useState<Move | null>(null);
  const [pending, setPending] = useState<Move | null>(null);
  const [picker, setPicker] = useState(false);
  const [pickerClosing, setPickerClosing] = useState(false);
  const [repGoal, setRepGoal] = useState(8);
  const [holdMinutes, setHoldMinutes] = useState(0);
  const [holdSeconds, setHoldSeconds] = useState(20);
  const [count, setCount] = useState(0);
  const [moment, setMoment] = useState(0);
  const [viewportHeight, setViewportHeight] = useState(0);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const timed = move === 'plank';
  const holdGoal = holdMinutes * 60 + holdSeconds;
  const goal = timed ? holdGoal : repGoal;
  const item = move ? moves[move] : null;
  const cue = item?.cues[Math.min(moment, item.cues.length - 1)];
  const title = stage === 'recap' ? 'Session summary' : stage === 'session' && item ? item.title : 'Form check';
  // Distribute the extra height across the panels on taller phones. Short screens still scroll.
  const availableHeight = viewportHeight - insets.top - spacing.md - 13;
  const setupSpace = Math.min(170, Math.max(0, availableHeight - 555));
  const cameraHeight = 248 + Math.min(180, Math.max(0, availableHeight - 555));
  const recapSpace = Math.min(35, Math.max(0, (availableHeight - 500) * 0.15));

  useFocusEffect(useCallback(() => () => {
    if (closeTimer.current !== null) clearTimeout(closeTimer.current);
    closeTimer.current = null;
    setPicker(false);
    setPickerClosing(false);
    setStage('setup');
  }, []));

  function closePicker(confirm: boolean) {
    if (pickerClosing || (confirm && !pending)) return;
    const finish = () => {
      if (confirm) setMove(pending);
      closeTimer.current = null;
      setPicker(false);
      setPickerClosing(false);
    };
    if (reduceMotion) finish();
    else {
      setPickerClosing(true);
      closeTimer.current = setTimeout(finish, 380);
    }
  }

  function changeRepGoal(direction: number) {
    setRepGoal(value => Math.max(1, Math.min(30, value + direction)));
  }

  function nextMoment() {
    const next = Math.min(goal, count + (timed ? HOLD_STEP : 1));
    setCount(next);
    setMoment(value => value + 1);
    if (next === goal) setStage('recap');
  }

  function startSession() {
    setCount(0);
    setMoment(0);
    setStage('session');
  }

  const content = (
    <>
      <View style={styles.header}>
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.body}>{stage === 'setup' ? 'Set your camera and goal.' : stage === 'session' ? 'Live coaching preview' : 'Your set at a glance'}</Text>
      </View>

      {stage === 'setup' && (
        <>
          <Pressable accessibilityRole="button" style={({ pressed }) => [styles.selector, pressed && styles.pressed]}
            onPress={() => { setPending(move); setPicker(true); }}>
            <Text style={styles.buttonLabel}>{item ? 'Change exercise' : 'Choose an exercise'}</Text>
            <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
          </Pressable>
          <View style={[styles.card, styles.hero, { height: 146 + setupSpace * 0.65 }]}>
            <View style={styles.flex}>
              <Text style={[styles.small, styles.heroEyebrow, styles.blue]}>{item?.view ?? 'Exercise preview'}</Text>
              <Text style={[styles.heroTitle, !item && styles.emptyTitle]}>{item?.title ?? 'No exercise selected'}</Text>
              <Text style={[styles.body, styles.heroBody]}>{item ? timed ? 'Time your hold.' : 'Track your reps.' : 'Pick a move for camera setup.'}</Text>
            </View>
            <View style={[styles.heroArt, { height: 120 + setupSpace * 0.65 }]}>{move ? <AnimatedExercise key={move} move={move} /> : <View style={styles.emptyArt}><Ionicons name="scan-outline" size={30} color={colors.primary} /></View>}</View>
          </View>
          <View style={[styles.card, styles.row, styles.setupCard, { minHeight: 80 + setupSpace * 0.18 }]}>
            <View style={styles.flex}>
              <Text style={styles.heading}>{item ? `${item.view} setup` : 'Camera setup'}</Text>
              <Text style={styles.body}>{item?.phone ?? 'Phone placement and framing depend on the exercise you choose.'}</Text>
            </View>
            <View style={styles.scan}><Ionicons name="phone-portrait-outline" size={23} color={coachColors.axel.shade} /></View>
          </View>
          <View style={[styles.card, styles.row, styles.setupCard, { minHeight: 150 + setupSpace * 0.17 }]}>
            <View style={styles.flex}>
              <Text style={styles.heading}>{timed ? 'Hold duration' : 'Rep goal'}</Text>
              <Text style={styles.body}>{timed ? 'Choose how long to hold your plank.' : 'Choose how many reps to do before the set ends.'}</Text>
              {timed && holdGoal === 0 && <Text accessibilityLiveRegion="polite" style={styles.validation}>Choose a duration greater than zero.</Text>}
            </View>
            {timed ? (
              <View style={styles.durationFields}>
                <View style={styles.flex}>
                  <Text style={styles.durationUnit}>Minutes</Text>
                  <Wheel compact label="Plank minutes" options={HOLD_MINUTES} index={holdMinutes} onChange={setHoldMinutes} tint={coachColors.rex} />
                </View>
                <View style={styles.flex}>
                  <Text style={styles.durationUnit}>Seconds</Text>
                  <Wheel compact label="Plank seconds" options={HOLD_SECONDS} index={holdSeconds} onChange={setHoldSeconds} tint={coachColors.rex} />
                </View>
              </View>
            ) : <View style={styles.adjust}>
              {[-1, 1].map(direction => {
                const minus = direction < 0;
                const disabled = minus ? repGoal === 1 : repGoal === 30;
                return <View key={direction} style={styles.adjustSlot}>
                  {!minus && <Text accessibilityLiveRegion="polite" style={styles.goal}>{repGoal}</Text>}
                  <Pressable accessibilityRole="button" accessibilityLabel={minus ? 'Decrease goal' : 'Increase goal'} disabled={disabled}
                    accessibilityState={{ disabled }} onPress={() => changeRepGoal(direction)}
                    style={({ pressed }) => [styles.adjustButton, pressed && styles.pressed, disabled && styles.disabled]}>
                      <View style={styles.goalGlyph}><GoalIcon minus={minus} /></View>
                  </Pressable>
                </View>;
              })}
            </View>}
          </View>
          <View style={styles.bottomAction}><PreviewButton title="Start form check" disabled={!move || (timed && holdGoal === 0)}
            onPress={startSession} /></View>
        </>
      )}

      {stage === 'session' && move && cue && (
        <>
          <View style={[styles.camera, { height: cameraHeight }]}>
            <CameraWash />
            <LivePose move={move} cue={cue} />
            <Text style={styles.cameraLabel}>Simulated camera</Text>
            <View style={styles.counter}>
              <Animated.Text key={timed ? 'timer' : count} entering={reduceMotion || timed ? undefined : REP_ENTER}
                accessibilityLiveRegion="polite" style={styles.counterValue}>{timed ? formatTime(count) : `${count}/${goal}`}</Animated.Text>
              <Text style={[styles.small, styles.counterLabel]}>{timed ? 'Hold time' : 'Sample reps'}</Text>
            </View>
          </View>
          <View style={styles.coachingRow}>
            <CoachingBubble cue={cue} moment={moment} />
            <View pointerEvents="none" style={styles.coachSpot}>
              <SessionCoach key={cue.positive ? 'sage' : 'axel'} name={cue.positive ? 'sage' : 'axel'} moment={moment} />
            </View>
          </View>
          <View style={styles.actionRow}>
            <View style={styles.flex}><PreviewButton title="Play next moment" secondary onPress={nextMoment} /></View>
            <View style={styles.flex}><PreviewButton title="End session" onPress={() => setStage('recap')} /></View>
          </View>
        </>
      )}

      {stage === 'recap' && item && (
        <Animated.View entering={reduceMotion ? undefined : RECAP_ENTER} style={styles.recap}>
          <View style={[styles.card, styles.row, styles.result, { minHeight: 112 + recapSpace * 0.5 }]}>
            <View style={styles.flex}>
              <Text style={[styles.small, styles.blue]}>{item.title}</Text>
              {timed ? <RecapHold seconds={count} /> : <Text style={styles.total}>{count} {count === 1 ? 'rep' : 'reps'}</Text>}
            </View>
            <SessionCoach name="rex" />
          </View>
          <View style={styles.recapFeedback}>
            <View style={styles.recapEncouragement}>
              <Text accessibilityRole="header" style={styles.encouragementTitle}>
                {count === goal ? 'Nice work finishing your set!' : 'Showing up is a win'}
              </Text>
              <Text style={styles.noteBody}>
                {count > 0
                  ? 'Pick one cue below to focus on in your next set.'
                  : 'Take your time and try a short set when you’re ready.'}
              </Text>
            </View>
            <View style={[styles.card, styles.note, styles.wentWell, { minHeight: 82 + recapSpace }]}>
              <Text style={[styles.heading, styles.noteHeading, styles.goodInk]}>What went well</Text>
              <Text style={styles.noteBody}>{count ? item.good : 'No completed movement to review.'}</Text>
            </View>
            <View style={[styles.card, styles.note, styles.improve, { minHeight: 82 + recapSpace }]}>
              <Text style={[styles.heading, styles.noteHeading, styles.improveInk]}>What to improve</Text>
              <Text style={styles.noteBody}>{count ? item.improve : 'Try a short set so there’s movement to review.'}</Text>
            </View>
          </View>
          <View style={styles.recapActions}>
            <PreviewButton title="Try another set" onPress={startSession} />
            <PreviewButton title="Back to exercises" secondary onPress={() => setStage('setup')} />
          </View>
        </Animated.View>
      )}
    </>
  );

  return (
    <View style={styles.screen} onLayout={({ nativeEvent }) => setViewportHeight(nativeEvent.layout.height)}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[styles.content, { paddingTop: insets.top + spacing.md }]}>{content}</ScrollView>
      <Modal transparent visible={picker} presentationStyle="overFullScreen" animationType="none"
        onRequestClose={() => closePicker(false)} statusBarTranslucent navigationBarTranslucent>
        <View style={styles.overlay}>
          <Pressable accessibilityRole="button" accessibilityLabel="Close exercise picker" style={StyleSheet.absoluteFill} onPress={() => closePicker(false)} />
          {!pickerClosing && <View pointerEvents="none" style={[styles.sheetBase, { height: insets.bottom + 48 }]} />}
          {!pickerClosing && <Animated.View accessibilityViewIsModal entering={reduceMotion ? undefined : SHEET_ENTER}
            exiting={reduceMotion ? undefined : SHEET_EXIT} style={[styles.sheet, { paddingBottom: insets.bottom + spacing.md }]}>
            <View style={styles.sheetHeader}>
              <Pressable accessibilityRole="button" accessibilityLabel="Back to setup" style={styles.back} onPress={() => closePicker(false)}>
                <Ionicons name="chevron-back" size={21} color={colors.text} />
              </Pressable>
              <Text style={styles.sheetTitle}>Choose exercise</Text>
              <View style={styles.backSpacer} />
            </View>
            <ScrollView contentContainerStyle={styles.choices} keyboardShouldPersistTaps="handled">
              {MOVE_KEYS.map(key => (
                <Pressable key={key} accessibilityRole="button" accessibilityState={{ selected: pending === key }}
                  onPress={() => setPending(key)} style={({ pressed }) => [styles.selector, pending === key && styles.selected, pressed && styles.pressed]}>
                  <Text style={styles.buttonLabel}>{moves[key].title}</Text>
                  <Text style={styles.small}>{moves[key].view}</Text>
                </Pressable>
              ))}
            </ScrollView>
            <PreviewButton title="Done" disabled={!pending} onPress={() => closePicker(true)} />
          </Animated.View>}
        </View>
      </Modal>
    </View>
  );
}

const feedbackTones = {
  good: { backgroundColor: coachColors.sage.wash, borderColor: `${coachColors.sage.ink}73` },
  improve: { backgroundColor: '#FFF0C5', borderColor: `${colors.warning}A6` },
};

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { flexGrow: 1, paddingHorizontal: 17, paddingBottom: 13, gap: 10 },
  header: { gap: 4, marginBottom: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  actionRow: { flexDirection: 'row', gap: 8, marginTop: 'auto' },
  bottomAction: { marginTop: 'auto' },
  flex: { flex: 1 },
  title: { fontFamily: fonts.headingHeavy, fontSize: 32, lineHeight: 35, letterSpacing: -1.05, color: colors.text },
  heroTitle: { fontFamily: fonts.heading, fontSize: 25, lineHeight: 28, marginVertical: 4, color: colors.text },
  emptyTitle: { fontSize: 20, lineHeight: 22 },
  heroEyebrow: { fontSize: 13 },
  heroBody: { fontSize: 14, lineHeight: 18 },
  heading: { fontFamily: fonts.bodyExtraBold, fontSize: 16, color: colors.text },
  body: { fontFamily: fonts.body, fontSize: 12, lineHeight: 17, color: colors.text },
  small: { fontFamily: fonts.bodyBold, fontSize: 11, color: colors.text },
  blue: { color: colors.primaryPressed },
  action: { minHeight: 56, borderRadius: 13, paddingHorizontal: 8, justifyContent: 'center', alignItems: 'center', backgroundColor: colors.primary, borderBottomWidth: 4, borderBottomColor: colors.primaryPressed },
  secondaryAction: { backgroundColor: coachColors.rex.wash, borderBottomColor: colors.border },
  disabledAction: { backgroundColor: colors.disabled, borderBottomColor: colors.disabledEdge },
  actionLabel: { fontFamily: fonts.bodyExtraBold, fontSize: 15, color: colors.onPrimary, textAlign: 'center' },
  secondaryLabel: { color: colors.primaryPressed },
  selector: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 56, paddingHorizontal: 13, borderRadius: 13, borderWidth: 1, borderBottomWidth: 4, borderColor: colors.border, backgroundColor: colors.surface },
  selected: { borderColor: colors.primary, backgroundColor: coachColors.rex.wash },
  pressed: { borderBottomWidth: 1, transform: [{ translateY: 3 }] },
  buttonLabel: { fontFamily: fonts.bodyExtraBold, fontSize: 15, color: colors.text },
  card: { backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 2, borderColor: colors.border, padding: 13, gap: 4 },
  hero: { flexDirection: 'row', alignItems: 'center', gap: 8, overflow: 'hidden', backgroundColor: coachColors.rex.wash,
    experimental_backgroundImage: `linear-gradient(125deg, ${colors.surface} 25%, ${coachColors.rex.wash} 100%)` },
  heroArt: { width: '54%', maxWidth: 235, justifyContent: 'center', alignItems: 'center' },
  setupCard: { paddingVertical: 16, justifyContent: 'center' },
  emptyArt: { width: 72, height: 72, borderRadius: 18, borderWidth: 1, borderStyle: 'dashed', borderColor: colors.primary, justifyContent: 'center', alignItems: 'center', backgroundColor: coachColors.rex.wash },
  scan: { height: 34, width: 34, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: coachColors.axel.wash },
  adjust: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  adjustSlot: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  goal: { minWidth: 43, textAlign: 'center', fontFamily: fonts.bodyExtraBold, color: colors.primaryPressed, fontSize: 15, fontVariant: ['tabular-nums'] },
  durationFields: { width: 152, flexDirection: 'row', gap: 6 },
  durationUnit: { textAlign: 'center', fontFamily: fonts.bodyBold, fontSize: 13, color: colors.text },
  validation: { fontFamily: fonts.bodyMedium, fontSize: 13, color: colors.danger },
  adjustButton: { height: 56, width: 48, borderRadius: 12, backgroundColor: coachColors.rex.wash, borderColor: colors.border, borderWidth: 1, borderBottomWidth: 4, alignItems: 'center', justifyContent: 'center' },
  goalGlyph: { transform: [{ translateY: 2 }] },
  disabled: { opacity: 0.5 },
  camera: { backgroundColor: coachColors.rex.wash, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, overflow: 'hidden' },
  cameraLabel: { position: 'absolute', top: 10, left: 10, padding: 6, backgroundColor: colors.surface, borderRadius: radius.sm, fontFamily: fonts.bodyBold, color: colors.text, fontSize: 11 },
  counter: { position: 'absolute', top: 10, right: 10, minWidth: 60, paddingHorizontal: 9, paddingVertical: 7, alignItems: 'center', backgroundColor: colors.surface, borderRadius: 11 },
  counterValue: { fontFamily: fonts.headingHeavy, fontSize: 24, color: colors.primaryPressed, fontVariant: ['tabular-nums'] },
  counterLabel: { fontSize: 10 },
  coachingRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  cue: { minHeight: 160, justifyContent: 'center', paddingVertical: 13, paddingHorizontal: 14, borderRadius: 22 },
  cueCopy: { flex: 1, zIndex: 1, transformOrigin: 'right 46%' },
  bubbleTail: { position: 'absolute', right: -22, top: '46%', marginTop: -11 },
  coachSpot: { width: '32%', maxWidth: 126, height: 130 },
  liveCoach: { width: '100%', height: 130 },
  cueTitle: { fontFamily: fonts.bodyExtraBold, fontSize: 20, lineHeight: 25, color: colors.text, marginTop: 3 },
  cueBody: { fontFamily: fonts.bodyMedium, fontSize: 15, lineHeight: 20, color: colors.text, marginTop: 3 },
  recap: { flexGrow: 1, gap: 14 },
  recapFeedback: { flexGrow: 1, justifyContent: 'center', gap: spacing.sm },
  recapEncouragement: { paddingHorizontal: 4, paddingBottom: spacing.sm, gap: 4 },
  encouragementTitle: { fontFamily: fonts.heading, fontSize: 22, color: colors.text },
  recapActions: { gap: spacing.sm, paddingTop: 4 },
  result: { paddingHorizontal: 13, paddingVertical: 8, backgroundColor: coachColors.rex.wash },
  total: { fontFamily: fonts.headingHeavy, fontSize: 35, letterSpacing: -1, color: colors.primaryPressed },
  coach: { width: 86, height: 90 },
  note: { paddingHorizontal: 13, paddingVertical: 8, justifyContent: 'center', borderRadius: 22 },
  noteBody: { fontFamily: fonts.bodyMedium, fontSize: 15, lineHeight: 21, color: '#000000' },
  wentWell: feedbackTones.good,
  improve: feedbackTones.improve,
  noteHeading: { fontSize: 18 },
  goodInk: { color: coachColors.sage.shade },
  improveInk: { color: '#684700' },
  overlay: { flex: 1, backgroundColor: '#1E2A3A70', justifyContent: 'flex-end' },
  sheetBase: { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: colors.background },
  sheet: { maxHeight: '94%', padding: spacing.md, gap: 8, borderTopLeftRadius: 24, borderTopRightRadius: 24, backgroundColor: colors.background },
  sheetHeader: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  sheetTitle: { flex: 1, textAlign: 'center', fontFamily: fonts.heading, fontSize: 24, color: colors.text },
  back: { width: 44, height: 44, borderRadius: radius.md, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  backSpacer: { width: 44 },
  choices: { gap: 6, paddingVertical: 4 },
});
