import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Circle, Path } from 'react-native-svg';

import { Card } from '@/components/ui';
import { colors, fonts, MAX_TEXT_GROWTH } from '@/constants/theme';
import { useOptionalWorkouts } from '@/features/workouts/data/store';

import { formatTime } from './format';
import { HowToSheet } from './how-to-sheet';
import { KIND_COLORS, KIND_LABELS } from './kinds';
import { LibraryRow, SupportBadge } from './library-row';
import { MOVES, todaysMoves } from './moves/profiles';
import type { Kind, MoveProfile } from './moves/types';
import { useFormCheck, type SetResult } from './store';

const KINDS: { kind: Kind | 'all'; label: string }[] = [
  { kind: 'all', label: 'All' },
  ...(Object.keys(KIND_LABELS) as Kind[]).map((kind) => ({ kind, label: KIND_LABELS[kind] })),
];

/** What a person last did of a move: 'Last: 8 of 10' for reps, 'Last: 0:45' for a hold. */
function lastDetail(result: SetResult) {
  if (result.goal.type === 'hold') return `Last: ${formatTime(Math.round(result.holdSeconds ?? 0) * 1000)}`;
  return `Last: ${result.reps} of ${result.goal.reps}`;
}

/** The Form check tab: pick a move, see what the camera can do for it, and how to do it. */
export default function LibraryScreen() {
  const { settings, saveSettings, recent } = useFormCheck();
  const [query, setQuery] = useState('');
  const [kind, setKind] = useState<Kind | 'all'>('all');
  const [howTo, setHowTo] = useState<MoveProfile | null>(null);

  const shows = (move: MoveProfile) =>
    (kind === 'all' || move.kind === kind) && move.name.toLowerCase().includes(query.trim().toLowerCase());
  const open = (move: MoveProfile) =>
    move.support === 'guide'
      ? router.push({ pathname: '/form-check/guide/[move]', params: { move: move.id } })
      : router.push({ pathname: '/form-check/[move]', params: { move: move.id } });

  // Today's workout (one done today, or the next), on a training day or once it's done.
  const workouts = useOptionalWorkouts();
  const today = workouts?.today;
  const next =
    today && (today.isTrainingDay || today.done) ? workouts?.plan?.workouts.find((w) => w.id === today.workoutId) : undefined;
  const range = (min: number, max: number) => (min === max ? String(min) : `${min}–${max}`);
  const planned = next
    ? todaysMoves(
        next.exercises.map((e) => e.exerciseId),
        Object.fromEntries(next.exercises.map((e) => [e.exerciseId, `${e.sets} × ${range(e.repsMin, e.repsMax)}`])),
      ).filter(({ move }) => shows(move))
    : [];
  const lately = recent(3).flatMap((result) => {
    const move = MOVES.find((m) => m.id === result.move);
    return move && shows(move) ? [{ move, detail: lastDetail(result) }] : [];
  });
  const all = MOVES.filter(shows);

  const hideLegend = () => saveSettings({ ...settings, legendSeen: true }).catch(() => {});

  const section = (title: string, items: { move: MoveProfile; detail: string }[], aside?: string) =>
    items.length ? (
      <View key={title} style={styles.section}>
        <View style={styles.sectionHead}>
          <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} accessibilityRole="header" style={styles.heading}>
            {title}
          </Text>
          {aside ? (
            <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.aside}>
              {aside}
            </Text>
          ) : null}
        </View>
        <View style={styles.list}>
          {items.map(({ move, detail }, i) => (
            <LibraryRow
              key={move.id}
              move={move}
              detail={detail}
              wash={KIND_COLORS[move.kind].wash}
              last={i === items.length - 1}
              onPress={() => open(move)}
              onInfo={() => setHowTo(move)}
            />
          ))}
        </View>
      </View>
    ) : null;

  return (
    <SafeAreaView edges={['top']} style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} accessibilityRole="header" style={styles.title}>
          Form check
        </Text>
        <View style={styles.search}>
          <Svg width={20} height={20} viewBox="0 0 24 24">
            <Circle cx={11} cy={11} r={7} fill="none" stroke={colors.textSoft} strokeWidth={2.2} />
            <Path d="M20 20l-4-4" stroke={colors.textSoft} strokeWidth={2.2} strokeLinecap="round" />
          </Svg>
          <TextInput
            accessibilityLabel="Search moves"
            placeholder="Search moves"
            placeholderTextColor={colors.textSoft}
            value={query}
            onChangeText={setQuery}
            returnKeyType="search"
            autoCorrect={false}
            maxFontSizeMultiplier={MAX_TEXT_GROWTH}
            style={styles.input}
          />
        </View>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          accessibilityRole="radiogroup"
          accessibilityLabel="Kind of move"
          style={styles.chipScroll}
          contentContainerStyle={styles.chips}>
          {KINDS.map(({ kind: k, label }) => {
            const on = k === kind;
            const tint = k === 'all' ? { wash: colors.surfaceMuted, ink: colors.text } : KIND_COLORS[k];
            return (
              <Pressable
                key={k}
                accessibilityRole="radio"
                accessibilityState={{ checked: on }}
                accessibilityLabel={label}
                onPress={() => setKind(k)}
                style={[
                  styles.chip,
                  // Each kind in its light wash; the chosen one, All included, filled with its ink.
                  { backgroundColor: on ? tint.ink : tint.wash },
                  on && { borderColor: tint.ink },
                ]}>
                <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={[styles.chipText, { color: on ? colors.onPrimary : tint.ink }]}>
                  {label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {settings.legendSeen ? null : (
          <Card style={styles.legend}>
            <View style={styles.legendHead}>
              <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.legendTitle}>
                What the camera can do
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Got it, hide this"
                onPress={hideLegend}
                style={styles.hide}>
                <Svg width={12} height={12} viewBox="0 0 24 24">
                  <Path d="M6 6l12 12M18 6L6 18" stroke={colors.textSoft} strokeWidth={3} strokeLinecap="round" />
                </Svg>
              </Pressable>
            </View>
            <LegendRow badge="Coaching" text="Counts your reps and coaches your form" />
            <LegendRow badge="Counts only" text="Counts your reps, no form cues yet" />
            <LegendRow badge="Guide" text="No camera: tips, and you log the reps" />
          </Card>
        )}

        {section("In today's workout", planned, next?.name)}
        {section('Recent', lately)}
        {section('All moves', all.map((move) => ({ move, detail: move.equipment })))}
      </ScrollView>
      <HowToSheet move={howTo} onClose={() => setHowTo(null)} />
    </SafeAreaView>
  );
}

function LegendRow({ badge, text }: { badge: 'Coaching' | 'Counts only' | 'Guide'; text: string }) {
  return (
    <View style={styles.legendRow}>
      <View style={styles.legendBadge}>
        <SupportBadge label={badge} />
      </View>
      <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.legendText}>
        {text}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  // The tab bar sits over the bottom of this screen, so the list scrolls clear of it.
  content: { gap: 12, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 120 },
  title: { fontFamily: fonts.headingHeavy, fontSize: 34, lineHeight: 40, letterSpacing: -0.5, color: colors.text },
  search: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  input: { flex: 1, minWidth: 0, fontFamily: fonts.body, fontSize: 16, color: colors.text },
  chipScroll: { flexGrow: 0, marginHorizontal: -16 },
  chips: { gap: 8, paddingHorizontal: 16 },
  chip: {
    minHeight: 44,
    paddingHorizontal: 14,
    borderRadius: 999,
    borderWidth: 2,
    borderColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipText: { fontFamily: fonts.bodyExtraBold, fontSize: 15 },
  legend: { gap: 8, paddingVertical: 12, paddingHorizontal: 14, borderRadius: 18 },
  legendHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  legendTitle: { fontFamily: fonts.bodyExtraBold, fontSize: 15, lineHeight: 20, color: colors.text },
  hide: {
    width: 44,
    height: 44,
    marginVertical: -6,
    marginRight: -8,
    borderRadius: 10,
    backgroundColor: colors.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  legendRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  legendBadge: { width: 100, alignItems: 'flex-start' },
  legendText: { flex: 1, fontFamily: fonts.body, fontSize: 14, lineHeight: 19, color: colors.text },
  section: { gap: 8 },
  sectionHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', paddingHorizontal: 4, paddingTop: 8 },
  heading: { fontFamily: fonts.bodyExtraBold, fontSize: 17, lineHeight: 22, color: colors.text },
  aside: { fontFamily: fonts.bodySemiBold, fontSize: 15, color: colors.textSoft },
  list: {
    paddingLeft: 12,
    paddingRight: 8,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
});
