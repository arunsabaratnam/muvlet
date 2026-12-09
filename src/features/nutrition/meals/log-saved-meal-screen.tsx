import { Image } from 'expo-image';
import { router, useLocalSearchParams, useNavigation } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/ui/button';
import { colors, fonts } from '@/constants/theme';
import { withCommas } from '@/features/onboarding/plan';
import { useDb } from '@/lib/db/context';

import { BackButton } from '../add/back-button';
import { PlateFigure } from '../foods/plate-figure';
import { leavesLine, scaleLabel } from '../foods/portions';
import { PortionTiles } from '../foods/portion-tiles';
import { whenNow } from '../log/copy';
import { dayLabel, SLOT_LABELS, useToday } from '../log/dates';
import { useDayLog, useFoodLog } from '../log/store';
import { dayTotals } from '../log/totals';
import type { Nutrients } from '../log/types';
import { MealTotals } from '../meal/meal-totals';
import { WhenSheet, type When } from '../meal/when-sheet';
import { photoSource } from '../photos/photos';
import { useNutritionSettings } from '../settings-store';
import { food as foodStyles, TEXT_GROWTH } from '../styles';
import { useBusy } from '@/lib/use-busy';

import { entryForSavedMeal, getSavedMeal, perServing, type SavedMeal } from './saved-meals';
import { ServingsSheet } from './servings-sheet';

type Params = { id: string; day?: string };

/** The servings tiles, as on the canvas. */
const TILE_SERVINGS = [0.5, 1, 2];

/** "½ serving", "1 serving", "1½ servings". */
const servingsLabel = (n: number) => scaleLabel('1 serving', n);

const times = (n: Nutrients, by: number): Nutrients => ({
  calories: n.calories * by,
  protein: n.protein * by,
  carbs: n.carbs * by,
  fat: n.fat * by,
});

/** Log a saved meal by the serving. */
export default function LogSavedMealScreen() {
  const { id } = useLocalSearchParams<Params>();
  const db = useDb();
  const navigation = useNavigation();
  const [meal, setMeal] = useState<SavedMeal | null | undefined>(undefined);
  const [failed, setFailed] = useState(false);
  const [reads, setReads] = useState(0);

  // Read again on coming back from Edit meal.
  useEffect(() => navigation.addListener('focus', () => setReads((n) => n + 1)), [navigation]);
  useEffect(() => {
    let live = true;
    getSavedMeal(db, id).then(
      (found) => {
        if (!live) return;
        setFailed(false);
        setMeal(found);
      },
      () => {
        if (!live) return;
        setFailed(true);
        setMeal(null);
      },
    );
    return () => {
      live = false;
    };
  }, [db, id, reads]);

  if (meal === undefined) return <SafeAreaView style={[foodStyles.screen, styles.screen]} />;
  if (meal === null) {
    return (
      <SafeAreaView edges={['top']} style={[foodStyles.screen, styles.screen]}>
        <View style={foodStyles.content}>
          <BackButton />
          <Text maxFontSizeMultiplier={TEXT_GROWTH} style={foodStyles.muted}>
            {failed ? "Couldn't load this meal" : "This meal isn't saved any more"}
          </Text>
        </View>
      </SafeAreaView>
    );
  }
  return <LogSavedMeal meal={meal} />;
}

function LogSavedMeal({ meal }: { meal: SavedMeal }) {
  const { day } = useLocalSearchParams<Params>();
  const log = useFoodLog();
  const { settings } = useNutritionSettings();
  const current = useToday();
  const { busy, run } = useBusy();
  const [servings, setServings] = useState(1);
  const [when, setWhen] = useState<When>(() => whenNow(day));
  const [choosingWhen, setChoosingWhen] = useState(false);
  const [choosingOther, setChoosingOther] = useState(false);

  const serving = perServing(meal);
  const totals = times(serving, servings);
  const { entries } = useDayLog(when.day);
  const line = leavesLine(settings, dayTotals(entries), totals, when.day === current);
  const detail = (n: Nutrients) =>
    settings.showCalories ? `${withCommas(Math.round(n.calories))} kcal` : `${Math.round(n.protein)} g protein`;

  const logIt = () =>
    run(async () => {
      try {
        await log.add(entryForSavedMeal(meal, servings, when));
      } catch {
        Alert.alert("Couldn't save that", 'Nothing was logged. Check your phone has space, then try again.');
        return;
      }
      router.dismissTo('/food');
    });

  return (
    <SafeAreaView edges={['top', 'bottom']} style={[foodStyles.screen, styles.screen]}>
      <ScrollView contentContainerStyle={foodStyles.content}>
        <View style={styles.top}>
          <BackButton />
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push({ pathname: '/log/edit-meal/[id]', params: { id: meal.id } })}
            style={styles.edit}>
            <Text maxFontSizeMultiplier={TEXT_GROWTH} style={styles.editText}>
              Edit meal
            </Text>
          </Pressable>
        </View>

        <View style={styles.titleBlock}>
          <Text accessibilityRole="header" maxFontSizeMultiplier={TEXT_GROWTH} style={styles.title}>
            {meal.name}
          </Text>
          <Text maxFontSizeMultiplier={TEXT_GROWTH} style={foodStyles.muted}>
            {`Makes ${meal.makes === 1 ? '1 serving' : `${meal.makes} servings`}`}
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityHint="Change the day, meal or time"
            onPress={() => setChoosingWhen(true)}
            style={styles.pill}>
            <Text maxFontSizeMultiplier={TEXT_GROWTH} style={styles.pillText}>
              {`${dayLabel(when.day, current).split(',')[0]} · ${SLOT_LABELS[when.slot]}`}
            </Text>
          </Pressable>
        </View>

        {meal.photoUri ? (
          <Image
            source={{ uri: photoSource(meal.photoUri) ?? undefined }}
            style={styles.photo}
            contentFit="cover"
            accessibilityLabel={`Your photo of ${meal.name}`}
          />
        ) : (
          <PlateFigure caption={servingsLabel(servings)} scale={servings} />
        )}

        <View style={styles.section}>
          <Text maxFontSizeMultiplier={TEXT_GROWTH} style={styles.sectionLabel}>
            How much?
          </Text>
          <PortionTiles
            tiles={TILE_SERVINGS.map((n) => {
              const label = servingsLabel(n);
              const text = detail(times(serving, n));
              return { label, size: n, detail: text, accessibilityLabel: `${label}, ${text}` };
            })}
            selected={TILE_SERVINGS.indexOf(servings)}
            onSelect={(i) => setServings(TILE_SERVINGS[i])}
          />
          <Pressable accessibilityRole="button" onPress={() => setChoosingOther(true)} style={styles.other}>
            <Text maxFontSizeMultiplier={TEXT_GROWTH} style={styles.otherText}>
              Other amount
            </Text>
          </Pressable>
        </View>

        <MealTotals totals={totals} />
      </ScrollView>

      <View style={styles.footer}>
        {line ? (
          <Text maxFontSizeMultiplier={TEXT_GROWTH} style={styles.leaves}>
            {line}
          </Text>
        ) : null}
        <Button title={`Log ${servingsLabel(servings)}`} disabled={busy} onPress={logIt} />
      </View>

      <WhenSheet
        visible={choosingWhen}
        value={when}
        today={current}
        onClose={() => setChoosingWhen(false)}
        onDone={(chosen) => {
          setWhen(chosen);
          setChoosingWhen(false);
        }}
      />
      <ServingsSheet
        visible={choosingOther}
        servings={servings}
        onClose={() => setChoosingOther(false)}
        onDone={(chosen) => {
          setServings(chosen);
          setChoosingOther(false);
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: {
    backgroundColor: colors.surface,
  },
  top: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  edit: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  editText: {
    fontFamily: fonts.bodyBold,
    fontSize: 16,
    color: colors.primaryPressed,
  },
  titleBlock: {
    gap: 6,
  },
  title: {
    fontFamily: fonts.headingHeavy,
    fontSize: 28,
    lineHeight: 32,
    color: colors.text,
  },
  pill: {
    alignSelf: 'flex-start',
    minHeight: 44,
    justifyContent: 'center',
    marginTop: 4,
    paddingHorizontal: 14,
    borderRadius: 999,
    backgroundColor: colors.background,
  },
  pillText: {
    fontFamily: fonts.bodyBold,
    fontSize: 14,
    color: colors.text,
  },
  photo: {
    height: 200,
    borderRadius: 22,
  },
  section: {
    gap: 10,
  },
  sectionLabel: {
    fontFamily: fonts.bodyBold,
    fontSize: 14,
    color: colors.textMuted,
  },
  other: {
    alignSelf: 'flex-start',
    minHeight: 44,
    justifyContent: 'center',
  },
  otherText: {
    fontFamily: fonts.bodyBold,
    fontSize: 15,
    color: colors.primaryPressed,
  },
  footer: {
    gap: 10,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 8,
    borderTopWidth: 1,
    borderTopColor: colors.surfaceMuted,
    backgroundColor: colors.surface,
  },
  leaves: {
    textAlign: 'center',
    fontFamily: fonts.body,
    fontSize: 14,
    color: colors.textMuted,
  },
});
