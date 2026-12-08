import { router } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle } from 'react-native-svg';

import { Button } from '@/components/ui/button';
import { colors, fonts } from '@/constants/theme';
import { DEFAULT_ANSWERS, type Goal } from '@/features/onboarding/answers';
import { withCommas } from '@/features/onboarding/plan';

import { BackButton } from '../add/back-button';
import { useLeaveGuard } from '../leave-guard';
import { NumberSheet } from '../number-sheet';
import {
  AVOIDS,
  deriveSettings,
  DIETS,
  type Avoid,
  type Diet,
  type Mode,
  type Overrides,
  type Targets,
} from '../settings';
import { useNutritionSettings } from '../settings-store';
import { food, TEXT_GROWTH } from '../styles';

import { AddDetailsCard } from './add-details-card';
import { ChoiceGroup } from './choice-group';
import { Chip } from './chip';
import { ValueRow } from './value-row';

const GOALS: Goal[] = ['Get stronger', 'Lose some fat', 'Feel fitter and healthier', 'Feel confident at the gym'];

const SHOW_FIRST = ['Calories', 'Protein', 'Just meals'] as const;
type ShowFirst = (typeof SHOW_FIRST)[number];
const MODE_OF: Record<ShowFirst, Mode> = { Calories: 'calories', Protein: 'protein', 'Just meals': 'meals' };
const NAME_OF: Record<Mode, ShowFirst> = { calories: 'Calories', protein: 'Protein', meals: 'Just meals' };

type Nutrient = keyof Targets;

/** Each target's name, unit and the range people can type. */
const TARGETS: Record<Nutrient, { name: string; min: number; max: number }> = {
  calories: { name: 'Calories', min: 1000, max: 6000 },
  protein: { name: 'Protein', min: 20, max: 400 },
  carbs: { name: 'Carbs', min: 20, max: 1000 },
  fat: { name: 'Fat', min: 20, max: 400 },
};

function shown(key: Nutrient, value: number) {
  return key === 'calories' ? `${withCommas(value)} kcal` : `${value} g`;
}

function spoken(key: Nutrient, value: number) {
  return `${TARGETS[key].name}, ${key === 'calories' ? `${withCommas(value)} kcal` : `${value} grams`}`;
}

/** Adds `item` to the list, or takes it out if it's there. */
function flip<T>(list: T[], item: T) {
  return list.includes(item) ? list.filter((x) => x !== item) : [...list, item];
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={styles.section}>
      <Text maxFontSizeMultiplier={TEXT_GROWTH} accessibilityRole="header" style={styles.sectionTitle}>
        {title}
      </Text>
      {children}
    </View>
  );
}

function Radio({ checked }: { checked: boolean }) {
  return (
    <Svg width={22} height={22} viewBox="0 0 22 22">
      <Circle cx={11} cy={11} r={10} fill="none" stroke={checked ? colors.primary : colors.disabledEdge} strokeWidth={2} />
      {checked ? <Circle cx={11} cy={11} r={5.5} fill={colors.primary} /> : null}
    </Svg>
  );
}

/** Space above and below the footer's button. */
const FOOTER_PAD = 12;

/** Goal & diet: the goal, what Food shows first, daily targets, and what people eat or avoid. */
export default function GoalScreen() {
  const insets = useSafeAreaInsets();
  const { answers, overrides, prefs, saveGoalAndDiet } = useNutritionSettings();
  const [goal, setGoal] = useState<Goal | null>(answers?.goal ?? null);
  const [showFirst, setShowFirst] = useState<Mode | undefined>(overrides.showFirst);
  const [targets, setTargets] = useState<NonNullable<Overrides['targets']>>(overrides.targets ?? {});
  const [diet, setDiet] = useState<Diet[]>(prefs.diet);
  const [avoid, setAvoid] = useState<Avoid[]>(prefs.avoid);
  const [editing, setEditing] = useState<Nutrient | null>(null);
  const [busy, setBusy] = useState(false);

  // Leaving asks first once anything differs from what's saved (a chip off and on again doesn't).
  const sorted = (list: string[]) => [...list].sort().join();
  const sameTargets = (a: object, b: object) =>
    JSON.stringify(Object.entries(a).sort()) === JSON.stringify(Object.entries(b).sort());
  const changed =
    goal !== (answers?.goal ?? null) ||
    showFirst !== overrides.showFirst ||
    !sameTargets(targets, overrides.targets ?? {}) ||
    sorted(diet) !== sorted(prefs.diet) ||
    sorted(avoid) !== sorted(prefs.avoid);
  const { allowLeave } = useLeaveGuard(changed);

  // What Food would show with these changes: worked out the same way Food works it out.
  const preview = deriveSettings({ ...(answers ?? DEFAULT_ANSWERS), goal }, { showFirst, targets });
  const typed = Object.keys(targets).length > 0;
  const rows = (preview.showCalories ? (['calories', 'protein', 'carbs', 'fat'] as const) : (['protein'] as const))
    .filter((key) => preview.targets?.[key] != null);

  const save = async () => {
    setBusy(true);
    try {
      await saveGoalAndDiet({
        goal,
        overrides: { ...(showFirst ? { showFirst } : {}), ...(typed ? { targets } : {}) },
        prefs: { diet, avoid },
      });
      allowLeave();
      router.back();
    } catch {
      Alert.alert("Couldn't save that", 'Check your phone has space, then try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <SafeAreaView edges={['top']} style={food.screen}>
      <ScrollView contentContainerStyle={[food.content, styles.content]}>
        <View style={styles.header}>
          <BackButton />
          <Text maxFontSizeMultiplier={TEXT_GROWTH} accessibilityRole="header" style={food.title}>
            Goal &amp; diet
          </Text>
        </View>

        <Section title="Goal">
          <View accessibilityRole="radiogroup" style={[food.card, styles.list]}>
            {GOALS.map((option, i) => (
              <Pressable
                key={option}
                accessibilityRole="radio"
                accessibilityState={{ checked: goal === option }}
                onPress={() => setGoal(option)}
                style={({ pressed }) => [
                  styles.goal,
                  i < GOALS.length - 1 && styles.divider,
                  pressed && styles.pressed,
                ]}>
                <Text maxFontSizeMultiplier={TEXT_GROWTH} style={styles.goalText}>
                  {option}
                </Text>
                <Radio checked={goal === option} />
              </Pressable>
            ))}
          </View>
        </Section>

        {/* Under 18, Food is always Just meals, so there's nothing to choose. */}
        {preview.isMinor ? null : (
          <Section title="Show first">
            <ChoiceGroup
              options={SHOW_FIRST}
              value={NAME_OF[preview.mode]}
              onChange={(name) => setShowFirst(MODE_OF[name])}
            />
          </Section>
        )}

        {preview.isMinor ? null : !preview.targets ? (
          <Section title="Daily targets">
            <AddDetailsCard />
          </Section>
        ) : (
          <Section title="Daily targets">
            <View style={[food.card, styles.list]}>
              {rows.map((key, i) => (
                <ValueRow
                  key={key}
                  label={TARGETS[key].name}
                  value={shown(key, preview.targets![key]!)}
                  accessibilityLabel={spoken(key, preview.targets![key]!)}
                  onPress={() => setEditing(key)}
                  last={i === rows.length - 1}
                />
              ))}
            </View>
            {typed ? (
              <Pressable accessibilityRole="button" onPress={() => setTargets({})} style={styles.reset}>
                <Text maxFontSizeMultiplier={TEXT_GROWTH} style={styles.resetText}>
                  Reset to suggested
                </Text>
              </Pressable>
            ) : null}
          </Section>
        )}

        <Section title="Diet">
          <View style={styles.chips}>
            {DIETS.map((option) => (
              <Chip
                key={option}
                label={option}
                selected={diet.includes(option)}
                onPress={() => setDiet(flip(diet, option))}
              />
            ))}
          </View>
        </Section>

        <Section title="Avoid">
          <View style={styles.chips}>
            {AVOIDS.map((option) => (
              <Chip
                key={option}
                label={option}
                selected={avoid.includes(option)}
                onPress={() => setAvoid(flip(avoid, option))}
              />
            ))}
          </View>
        </Section>
      </ScrollView>

      {/* The tab bar steps aside here, so the footer clears the home indicator itself. */}
      <View style={[styles.footer, { paddingBottom: FOOTER_PAD + insets.bottom }]}>
        <Button title="Save" disabled={busy} onPress={save} />
      </View>

      <NumberSheet
        visible={editing !== null}
        title={editing ? `Daily ${TARGETS[editing].name.toLowerCase()}` : ''}
        label={editing ? TARGETS[editing].name : ''}
        unit={editing === 'calories' ? 'kcal' : 'g'}
        value={editing ? (preview.targets?.[editing] ?? 0) : 0}
        min={editing ? TARGETS[editing].min : 0}
        max={editing ? TARGETS[editing].max : 0}
        whole
        onDone={(value) => {
          setTargets({ ...targets, [editing!]: value });
          setEditing(null);
        }}
        onClose={() => setEditing(null)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  content: {
    gap: 24,
  },
  header: {
    gap: 10,
    alignItems: 'flex-start',
  },
  section: {
    gap: 10,
  },
  sectionTitle: {
    fontFamily: fonts.bodyBold,
    fontSize: 14,
    color: colors.textSoft,
  },
  list: {
    overflow: 'hidden',
  },
  goal: {
    minHeight: 54,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingHorizontal: 18,
  },
  divider: {
    borderBottomWidth: 1,
    borderBottomColor: colors.surfaceMuted,
  },
  pressed: {
    backgroundColor: colors.surfaceMuted,
  },
  goalText: {
    flexShrink: 1,
    fontFamily: fonts.bodySemiBold,
    fontSize: 16,
    color: colors.text,
  },
  reset: {
    alignSelf: 'flex-start',
    minHeight: 44,
    justifyContent: 'center',
  },
  resetText: {
    fontFamily: fonts.bodyBold,
    fontSize: 15,
    color: colors.primaryPressed,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  // The tab bar steps aside on this page, so the footer adds the home-indicator inset itself.
  footer: {
    paddingHorizontal: 16,
    paddingTop: FOOTER_PAD,
    borderTopWidth: 1,
    borderTopColor: colors.surfaceMuted,
    backgroundColor: colors.surface,
  },
});
