import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Path } from 'react-native-svg';

import { Button } from '@/components/ui/button';
import { coachColors, colors, fonts, MAX_TEXT_GROWTH } from '@/constants/theme';
import { holdsWords } from '@/features/nutrition/search-text';

import type { Area, Equipment, Exercise } from '../content/types';
import { useWorkouts } from '../data/store';
import { tagsFor, type Tag } from '../domain/tags';
import { Drawing } from './drawing';

const AREAS: { area: Area; label: string }[] = [
  { area: 'legs', label: 'Legs' },
  { area: 'chest', label: 'Chest' },
  { area: 'back', label: 'Back' },
  { area: 'shoulders', label: 'Shoulders' },
  { area: 'arms', label: 'Arms' },
  { area: 'core', label: 'Core' },
];

const KIT: Partial<Record<Equipment, string>> = {
  cable: 'cables',
  'incline-bench': 'incline bench',
  'pullup-bar': 'pull-up bar',
};

/** "Dumbbells, bench", "Machine", or "No equipment". */
export function kitLabel(exercise: Exercise): string {
  const kit = exercise.equipment.filter((item) => item !== 'bodyweight');
  if (!kit.length) return 'No equipment';
  const text = kit.map((item) => KIT[item] ?? item).join(', ');
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** A name or one of its other names holds every word typed ("db press" → DB press). */
const matches = (exercise: Exercise, query: string) =>
  !query.trim() || holdsWords(exercise.name, query) || exercise.aliases.some((alias) => holdsWords(alias, query));

function SearchIcon() {
  return (
    <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke={colors.textSoft} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
      <Circle cx={11} cy={11} r={7} />
      <Path d="M20 20l-4-4" />
    </Svg>
  );
}

function BackIcon() {
  return (
    <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke={colors.primaryPressed} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round">
      <Path d="M15 6l-6 6 6 6" />
    </Svg>
  );
}

function Check({ on }: { on: boolean }) {
  return (
    <View style={[styles.check, on && styles.checkOn]}>
      {on ? (
        <Svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke={colors.onPrimary} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round">
          <Path d="M5 12.5l4.5 4.5L19 7.5" />
        </Svg>
      ) : null}
    </View>
  );
}

/** A tag's words: "In your plan", "Go easy: knees", "New move". */
function tagText(tag: Tag, exercise: Exercise, limits: string[]) {
  if (tag === 'in-plan') return 'In your plan';
  if (tag === 'new-move') return 'New move';
  const area = limits.find((limit) => exercise.avoidFor.includes(limit));
  return area ? `Go easy: ${area.toLowerCase()}` : 'Go easy';
}

/**
 * Every exercise (board 8), by body area, searchable. In pick mode (from a workout's "+ Add"),
 * rows tick on and off and the bottom button adds them; a swap takes one.
 */
export function LibraryScreen({ pick = false }: { pick?: boolean }) {
  const store = useWorkouts();
  const { content, profile, plan } = store;
  const insets = useSafeAreaInsets();
  const target = pick ? store.pick.target : null;
  const single = target?.kind === 'swap-live' || target?.kind === 'swap-workout';
  const [query, setQuery] = useState('');
  const [area, setArea] = useState<Area | null>(null);
  const [chosen, setChosen] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  // Taps faster than a redraw still finish only once.
  const finishing = useRef(false);

  const inPlan = new Set(plan?.workouts.flatMap((w) => w.exercises.map((e) => e.exerciseId)) ?? []);
  const shown = content.exercises.filter((e) => (!area || e.primary[0] === area) && matches(e, query));
  const sections = AREAS.map(({ area: a, label }) => ({ label, exercises: shown.filter((e) => e.primary[0] === a) })).filter(
    (section) => section.exercises.length,
  );

  const toggle = (id: string) =>
    setChosen((was) => (was.includes(id) ? was.filter((x) => x !== id) : single ? [id] : [...was, id]));

  const finish = async () => {
    if (finishing.current || !chosen.length) return;
    finishing.current = true;
    setBusy(true);
    try {
      await store.pick.finish(chosen);
      router.back();
    } catch {
      finishing.current = false;
      setBusy(false);
    }
  };

  const action = single ? 'Swap' : chosen.length ? `Add ${chosen.length} exercise${chosen.length === 1 ? '' : 's'}` : 'Add exercises';

  return (
    <SafeAreaView edges={['top']} style={styles.screen}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={[styles.content, { paddingBottom: target ? 120 : 40 }]}>
        <Pressable accessibilityRole="button" accessibilityLabel={target ? 'Back' : 'Back to Workouts'} onPress={() => router.back()} style={styles.back}>
          <BackIcon />
          <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.backText}>
            {target ? 'Back' : 'Workouts'}
          </Text>
        </Pressable>
        <Text accessibilityRole="header" maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.title}>
          Exercises
        </Text>
        <View style={styles.search}>
          <SearchIcon />
          <TextInput
            accessibilityLabel="Search exercises"
            value={query}
            onChangeText={setQuery}
            placeholder="Search, like squat or DB press"
            placeholderTextColor={colors.textFaint}
            autoCorrect={false}
            returnKeyType="search"
            maxFontSizeMultiplier={MAX_TEXT_GROWTH}
            style={styles.searchInput}
          />
        </View>
        <View style={styles.chips}>
          {[{ area: null, label: 'All' }, ...AREAS].map((chip) => {
            const on = chip.area === area;
            return (
              <Pressable
                key={chip.label}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                onPress={() => setArea(chip.area)}
                style={[styles.chip, on && styles.chipOn]}>
                <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={[styles.chipText, on && styles.chipTextOn]}>
                  {chip.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {sections.length ? null : (
          <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.empty}>
            No exercises match.
          </Text>
        )}
        {sections.map((section) => (
          <View key={section.label} style={styles.section}>
            <Text accessibilityRole="header" maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.sectionTitle}>
              {section.label}
            </Text>
            <View style={styles.card}>
              {section.exercises.map((exercise, i) => {
                const tags = tagsFor(exercise, profile, inPlan).map((tag) => ({ tag, text: tagText(tag, exercise, profile.limits) }));
                const kit = kitLabel(exercise);
                const on = chosen.includes(exercise.id);
                const label = [exercise.name, kit, ...tags.map((t) => t.text)].join(', ');
                return (
                  <Pressable
                    key={exercise.id}
                    accessibilityRole={target ? 'checkbox' : 'button'}
                    accessibilityLabel={label}
                    accessibilityState={target ? { checked: on } : undefined}
                    onPress={() => (target ? toggle(exercise.id) : router.push(`/workouts/exercise/${exercise.id}`))}
                    style={({ pressed }) => [styles.row, i < section.exercises.length - 1 && styles.divider, pressed && styles.pressed]}>
                    <View style={styles.thumb}>
                      <Drawing exerciseId={exercise.id} size={46} />
                    </View>
                    <View style={styles.texts}>
                      <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.name}>
                        {exercise.name}
                      </Text>
                      <View style={styles.meta}>
                        <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.kit}>
                          {kit}
                        </Text>
                        {tags.map(({ tag, text }) => (
                          <Text key={tag} maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={[styles.tag, tag === 'in-plan' && styles.tagPlan]}>
                            {text}
                          </Text>
                        ))}
                      </View>
                    </View>
                    {target ? <Check on={on} /> : null}
                  </Pressable>
                );
              })}
            </View>
          </View>
        ))}
      </ScrollView>

      {target ? (
        <View style={[styles.bottom, { paddingBottom: Math.max(insets.bottom, 14) + 6 }]}>
          <Button title={action} onPress={finish} disabled={busy || !chosen.length} />
        </View>
      ) : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    gap: 16,
    paddingTop: 8,
    paddingHorizontal: 20,
  },
  back: {
    alignSelf: 'flex-start',
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginLeft: -6,
  },
  backText: {
    fontFamily: fonts.bodyBold,
    fontSize: 16,
    color: colors.primaryPressed,
  },
  title: {
    fontFamily: fonts.headingHeavy,
    fontSize: 32,
    letterSpacing: -0.5,
    color: colors.text,
  },
  search: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  searchInput: {
    flex: 1,
    minHeight: 48,
    fontFamily: fonts.body,
    fontSize: 16,
    color: colors.text,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    minHeight: 40,
    paddingHorizontal: 14,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.border,
    justifyContent: 'center',
    backgroundColor: colors.surface,
  },
  chipOn: {
    borderColor: colors.text,
    backgroundColor: colors.text,
  },
  chipText: {
    fontFamily: fonts.bodyBold,
    fontSize: 14.5,
    color: colors.text,
  },
  chipTextOn: {
    color: colors.onPrimary,
  },
  empty: {
    fontFamily: fonts.body,
    fontSize: 16,
    color: colors.textMuted,
  },
  section: {
    gap: 10,
  },
  sectionTitle: {
    fontFamily: fonts.heading,
    fontSize: 20,
    color: colors.text,
  },
  card: {
    overflow: 'hidden',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 10,
    paddingHorizontal: 14,
  },
  divider: {
    borderBottomWidth: 1,
    borderColor: colors.surfaceMuted,
  },
  thumb: {
    width: 54,
    height: 54,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    backgroundColor: colors.surface,
  },
  texts: {
    flex: 1,
    gap: 4,
  },
  name: {
    fontFamily: fonts.bodyBold,
    fontSize: 16,
    color: colors.text,
  },
  meta: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
  },
  kit: {
    fontFamily: fonts.body,
    fontSize: 13.5,
    color: colors.textMuted,
  },
  tag: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
    overflow: 'hidden',
    backgroundColor: colors.surfaceMuted,
    fontFamily: fonts.bodyExtraBold,
    fontSize: 12,
    color: colors.textSoft,
  },
  tagPlan: {
    backgroundColor: coachColors.rex.wash,
    color: coachColors.rex.text,
  },
  check: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 2,
    borderColor: colors.disabledEdge,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkOn: {
    borderColor: colors.primary,
    backgroundColor: colors.primary,
  },
  bottom: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingTop: 14,
    paddingHorizontal: 20,
    borderTopWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.background,
  },
  pressed: {
    opacity: 0.7,
  },
});
