import { useRef, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';

import { Sheet } from '@/components/ui';
import { coachColors, colors, fonts, MAX_TEXT_GROWTH } from '@/constants/theme';

import type { CueId, MoveProfile } from './moves/types';
import type { AudioRoute } from './pose-camera';
import { useFormCheck, type FormCheckSettings, type VoiceMode } from './store';
import { needsHeadphones } from './voice';

const AXEL = coachColors.axel;
const CONNECT_LINE = 'Connect headphones to hear Axel.';
const MODES: { mode: VoiceMode; label: string; said: string }[] = [
  { mode: 'out-loud', label: 'Out loud', said: 'out loud' },
  { mode: 'headphones', label: 'Headphones', said: 'headphones only' },
  { mode: 'off', label: 'Off', said: 'off' },
];

/** Axel's voice and cues: when he speaks, what he counts, and which cues he leaves out. */
export function VoiceSheet({ move, visible, route, onTest, onClose }: {
  move: MoveProfile;
  visible: boolean;
  route: AudioRoute;
  onTest: () => void;
  onClose: () => void;
}) {
  // The sheet only draws while it's up, so its content stays as it slides away.
  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      header={
        <View style={styles.header}>
          <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} accessibilityRole="header" style={styles.title}>
            Axel&apos;s voice and cues
          </Text>
          <Pressable accessibilityRole="button" onPress={onClose} style={styles.done}>
            <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.doneText}>Done</Text>
          </Pressable>
        </View>
      }>
      <Body move={move} route={route} onTest={onTest} />
    </Sheet>
  );
}

/** One setting the sheet shows: how to read it and how to change it. */
type Control<T> = { get: (s: FormCheckSettings) => T; set: (s: FormCheckSettings, value: T) => FormCheckSettings };
const field = <K extends 'voice' | 'countAloud' | 'lastSeconds'>(key: K): Control<FormCheckSettings[K]> => ({
  get: s => s[key],
  set: (s, value) => ({ ...s, [key]: value }),
});
/** A cue's switch: on unless the cue is muted. */
const cueOn = (id: CueId): Control<boolean> => ({
  get: s => !s.mutedCues.includes(id),
  set: (s, on) => ({ ...s, mutedCues: [...s.mutedCues.filter(c => c !== id), ...(on ? [] : [id])] }),
});

function Body({ move, route, onTest }: { move: MoveProfile; route: AudioRoute; onTest: () => void }) {
  const { settings, saveSettings } = useFormCheck();
  // Each change shows at once and saves straight away. Saves build on what's shown, not on the
  // store's copy, which only changes once a save is stored, so quick changes don't undo each other.
  const [shown, setShown] = useState(settings);
  const latest = useRef(settings);
  const show = (next: FormCheckSettings) => {
    latest.current = next;
    setShown(next);
  };
  const change = <T,>(control: Control<T>, value: T) => {
    const before = control.get(latest.current);
    show(control.set(latest.current, value));
    saveSettings(latest.current).catch(() => {
      // Only this control goes back, and only if nothing has changed it since.
      if (control.get(latest.current) === value) show(control.set(latest.current, before));
      Alert.alert("Couldn't save that");
    });
  };
  const test = useVoiceTest(shown.voice, route, onTest);
  const watched = move.cues.filter(cue => !cue.safety);

  return (
    <ScrollView style={styles.scroll} contentContainerStyle={styles.body}>
      <View style={styles.card}>
        <View style={styles.speaks}>
          <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.speaksText}>Axel speaks</Text>
          <TestButton title="Test voice" disabled={test.disabled} onPress={test.press} />
        </View>
        <View accessibilityRole="radiogroup" accessibilityLabel="When Axel speaks" style={styles.track}>
          {MODES.map(({ mode, label }) => {
            const on = shown.voice === mode;
            return (
              <Pressable
                key={mode}
                accessibilityRole="radio"
                accessibilityState={{ checked: on }}
                onPress={() => {
                  if (!on) change(field('voice'), mode);
                }}
                style={[styles.option, on && styles.optionOn]}>
                <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={[styles.optionText, on && styles.optionTextOn]}>
                  {label}
                </Text>
              </Pressable>
            );
          })}
        </View>
        {test.connect ? (
          <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} accessibilityRole="alert" style={styles.connect}>{CONNECT_LINE}</Text>
        ) : null}
        <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.note}>
          With voice off, cues stay on screen in big type.
        </Text>
      </View>

      <View style={styles.list}>
        {/* A hold has no reps to count, only its last seconds. */}
        {move.goal.type === 'hold' ? (
          <SwitchRow
            title="Count down the last 3 seconds"
            note="Of a hold"
            value={shown.lastSeconds}
            onChange={on => change(field('lastSeconds'), on)}
            last
          />
        ) : (
          <SwitchRow
            title="Count my reps out loud"
            value={shown.countAloud}
            onChange={on => change(field('countAloud'), on)}
            last
          />
        )}
      </View>

      {watched.length ? (
        <View style={styles.cues}>
          <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} accessibilityRole="header" style={styles.cuesTitle}>
            {`Cues for ${move.name.toLowerCase()}`}
          </Text>
          <View style={styles.list}>
            {watched.map((cue, i) => (
              <SwitchRow
                key={cue.id}
                title={cue.text}
                value={cueOn(cue.id).get(shown)}
                onChange={on => change(cueOn(cue.id), on)}
                last={i === watched.length - 1}
              />
            ))}
          </View>
          <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={[styles.note, styles.cuesNote]}>
            If one keeps coming up when you&apos;re doing it right, turn it off. Safety cues and your limits always stay on.
          </Text>
        </View>
      ) : null}
    </ScrollView>
  );
}

/**
 * Test says Axel's line. With headphones-only and none in, it shows a line asking for them
 * instead; with the voice off there's nothing to hear.
 */
export function useVoiceTest(voice: VoiceMode, route: AudioRoute, onTest: () => void) {
  const [asked, setAsked] = useState(false);
  const missing = needsHeadphones(voice, route);
  return {
    disabled: voice === 'off',
    connect: asked && missing,
    press: () => {
      setAsked(missing);
      if (!missing) onTest();
    },
  };
}

/** Axel's play button: 'Test voice' in the sheet, 'Test' on Get in frame. */
export function TestButton({ title, label, disabled, onPress }: { title: string; label?: string; disabled: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      hitSlop={4}
      style={({ pressed }) => [styles.test, disabled && styles.testOff, pressed && styles.pressed]}>
      <View style={styles.play}>
        <Svg width={9} height={9} viewBox="0 0 24 24">
          <Path d="M8 4l13 8-13 8z" fill={colors.surface} />
        </Svg>
      </View>
      <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.testText}>{title}</Text>
    </Pressable>
  );
}

/** `Axel: out loud`, `Axel: headphones` or `Axel: off`; opens the voice sheet. */
export function VoiceChip({ voice, onPress }: { voice: VoiceMode; onPress: () => void }) {
  const { label, said } = MODES.find(m => m.mode === voice)!;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Axel's voice: ${said}. Change`}
      onPress={onPress}
      hitSlop={4}
      style={({ pressed }) => [styles.chip, pressed && styles.pressed]}>
      <ModeIcon voice={voice} />
      <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.chipText}>{`Axel: ${label.toLowerCase()}`}</Text>
      <Svg width={12} height={12} viewBox="0 0 24 24">
        <Path d="M9 5l7 7-7 7" fill="none" stroke={colors.textFaint} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" />
      </Svg>
    </Pressable>
  );
}

function ModeIcon({ voice }: { voice: VoiceMode }) {
  const line = { fill: 'none', stroke: colors.text, strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;
  if (voice === 'headphones') {
    return (
      <Svg width={18} height={18} viewBox="0 0 24 24">
        <Path d="M4 15v-3a8 8 0 0 1 16 0v3" {...line} />
        <Rect x={3} y={14} width={5} height={7} rx={2} {...line} />
        <Rect x={16} y={14} width={5} height={7} rx={2} {...line} />
      </Svg>
    );
  }
  return (
    <Svg width={18} height={18} viewBox="0 0 24 24">
      <Path d="M4 9h4l5-4v14l-5-4H4z" {...line} />
      <Path d={voice === 'off' ? 'M16 9.5l5 5M21 9.5l-5 5' : 'M16.5 9a4 4 0 0 1 0 6M19 6.5a7.5 7.5 0 0 1 0 11'} {...line} />
    </Svg>
  );
}

function SwitchRow({ title, note, value, onChange, last }: {
  title: string;
  note?: string;
  value: boolean;
  onChange: (on: boolean) => void;
  last: boolean;
}) {
  return (
    <View style={[styles.row, !last && styles.rowLine]}>
      <View style={styles.rowText}>
        <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.rowTitle}>{title}</Text>
        {note ? <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.note}>{note}</Text> : null}
      </View>
      <Switch accessibilityLabel={title} accessibilityHint={note} value={value} onValueChange={onChange} trackColor={{ true: colors.primary }} />
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  title: { flex: 1, fontFamily: fonts.headingHeavy, fontSize: 24, lineHeight: 30, color: colors.text },
  done: { minHeight: 44, minWidth: 44, justifyContent: 'center', paddingHorizontal: 4 },
  doneText: { fontFamily: fonts.bodyExtraBold, fontSize: 17, color: colors.primaryPressed },
  scroll: { flexShrink: 1 },
  body: { gap: 12, paddingBottom: 12 },
  card: { gap: 10, paddingVertical: 12, paddingHorizontal: 14, borderRadius: 20, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  speaks: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  speaksText: { fontFamily: fonts.bodyExtraBold, fontSize: 15, lineHeight: 20, color: colors.text },
  track: { flexDirection: 'row', gap: 4, padding: 4, borderRadius: 14, backgroundColor: colors.surfaceMuted },
  option: { flex: 1, minHeight: 44, borderRadius: 11, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 2 },
  optionOn: {
    backgroundColor: colors.surface,
    shadowColor: colors.text,
    shadowOpacity: 0.12,
    shadowRadius: 3,
    shadowOffset: { width: 0, height: 1 },
    elevation: 1,
  },
  optionText: { fontFamily: fonts.bodyBold, fontSize: 15, color: colors.textSoft, textAlign: 'center' },
  optionTextOn: { fontFamily: fonts.bodyExtraBold, color: colors.text },
  connect: { fontFamily: fonts.bodyBold, fontSize: 14, lineHeight: 19, color: AXEL.text },
  note: { fontFamily: fonts.bodyMedium, fontSize: 14, lineHeight: 19, color: colors.textSoft },
  list: { paddingHorizontal: 14, borderRadius: 20, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  row: { minHeight: 56, paddingVertical: 8, flexDirection: 'row', alignItems: 'center', gap: 12 },
  rowLine: { borderBottomWidth: 1, borderBottomColor: colors.surfaceMuted },
  rowText: { flex: 1, minWidth: 0, gap: 1 },
  rowTitle: { fontFamily: fonts.bodyBold, fontSize: 16, lineHeight: 21, color: colors.text },
  cues: { gap: 6 },
  cuesTitle: { paddingLeft: 4, fontFamily: fonts.bodyExtraBold, fontSize: 15, lineHeight: 20, color: colors.text },
  cuesNote: { paddingLeft: 4 },
  test: {
    minHeight: 36,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingLeft: 8,
    paddingRight: 12,
    borderRadius: 999,
    backgroundColor: AXEL.wash,
  },
  testOff: { opacity: 0.5 },
  play: { width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: AXEL.shade },
  testText: { fontFamily: fonts.bodyExtraBold, fontSize: 14, color: colors.text },
  chip: {
    minHeight: 36,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingLeft: 12,
    paddingRight: 10,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  chipText: { flexShrink: 1, fontFamily: fonts.bodyExtraBold, fontSize: 14, color: colors.text },
  pressed: { opacity: 0.7 },
});
