import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import { Button } from '@/components/ui/button';
import { colors, fonts } from '@/constants/theme';
import { useDb } from '@/lib/db/context';

import { BackButton } from '../add/back-button';
import { Field } from '../add/field';
import { parseNumber } from '../add/parse';
import { PlusIcon } from '../add/plus-icon';
import { entryOf, whenNow } from '../log/copy';
import { dayLabel, SLOT_LABELS, useToday } from '../log/dates';
import { useFoodLog } from '../log/store';
import { MealTotals } from '../meal/meal-totals';
import { WhenSheet, type When } from '../meal/when-sheet';
import { PhotoHeader } from '../photos/photo-header';
import { PhotoSourceSheet } from '../photos/photo-source-sheet';
import { deletePhoto } from '../photos/photos';
import { useShowCalories } from '../settings-store';
import { food as foodStyles, TEXT_GROWTH } from '../styles';
import { useLeaveGuard } from '../leave-guard';
import { useBusy } from '@/lib/use-busy';
import { Checkbox } from '../checkbox';

import { customItem, getCustomFood, saveCustomFood, type CustomFood } from './custom-foods';
import { servingsLabel, stepServings } from './servings';

type Params = { photo?: string; food?: string; day?: string };

/** Above these, a typed number is a slip of the thumb (as on Quick add). */
const MAX_KCAL = 10000;
const MAX_GRAMS = 1000;
const MAX_SERVING_GRAMS = 5000;

const within = (value: number | null, max: number) => (value !== null && value <= max ? value : null);
const typed = (text: string) => text.trim() !== '';

/** A nutrition label typed in by hand (until label reading arrives), logged and saved as a food. */
export default function LabelScreen() {
  const { food: savedId } = useLocalSearchParams<Params>();
  const db = useDb();
  const [saved, setSaved] = useState<{ food: CustomFood | null; failed?: true } | undefined>(
    savedId ? undefined : { food: null },
  );

  useEffect(() => {
    if (!savedId) return;
    let live = true;
    getCustomFood(db, savedId).then(
      (food) => live && setSaved({ food }),
      () => live && setSaved({ food: null, failed: true }),
    );
    return () => {
      live = false;
    };
  }, [db, savedId]);

  // While a saved food loads, and if it's gone, there's always a way back.
  if (saved === undefined || (savedId && !saved.food)) {
    return (
      <SafeAreaView edges={['top']} style={[foodStyles.screen, styles.screen]}>
        <View style={foodStyles.content}>
          <BackButton />
          {saved === undefined ? null : (
            <Text maxFontSizeMultiplier={TEXT_GROWTH} style={foodStyles.muted}>
              {saved.failed ? "Couldn't load this food" : "This food isn't saved any more"}
            </Text>
          )}
        </View>
      </SafeAreaView>
    );
  }
  return <LabelForm saved={saved.food} />;
}

function LabelForm({ saved }: { saved: CustomFood | null }) {
  const params = useLocalSearchParams<Params>();
  const db = useDb();
  const log = useFoodLog();
  const showCalories = useShowCalories();
  const current = useToday();
  const { busy, run } = useBusy();

  const start = (n: number | undefined) => (n === undefined ? '' : String(n));
  const [photo, setPhoto] = useState<string | null>(params.photo ?? saved?.photoUri ?? null);
  const [name, setName] = useState(saved?.name ?? '');
  const [serving, setServing] = useState(saved?.servingLabel ?? '');
  const [grams, setGrams] = useState(start(saved?.servingGrams ?? undefined));
  const [calories, setCalories] = useState(start(saved?.perServing.calories));
  const [protein, setProtein] = useState(start(saved?.perServing.protein));
  const [carbs, setCarbs] = useState(start(saved?.perServing.carbs));
  const [fat, setFat] = useState(start(saved?.perServing.fat));
  const [servings, setServings] = useState(1);
  const [save, setSave] = useState(true);
  const [when, setWhen] = useState<When>(() => whenNow(params.day));
  const [choosingWhen, setChoosingWhen] = useState(false);
  const [retaking, setRetaking] = useState(false);
  const logged = useRef(false);
  // While a save runs, and once the food is saved, its photo stays whatever happens next.
  const saving = useRef(false);
  const foodId = useRef<string | null>(saved?.id ?? null);
  const savedPhoto = useRef<string | null>(saved?.photoUri ?? null);

  // A photo taken here, not one a saved food already has, goes if nothing is added.
  const isNew = (p: string | null) => !!p && p !== savedPhoto.current;
  // Leaving asks first when it would throw away a photo taken here or anything typed; once the
  // screen really goes, a photo nobody kept is deleted.
  const entered = { name, serving, grams, calories, protein, carbs, fat, servings, when };
  const [startedWith] = useState(entered);
  const fromScan = !!params.photo && !saved;
  const changed = photo !== (saved?.photoUri ?? null) || JSON.stringify(entered) !== JSON.stringify(startedWith);
  const { allowLeave } = useLeaveGuard(changed, {
    onLeave: () => {
      if (!logged.current && !saving.current && isNew(photo)) deletePhoto(photo);
    },
    ...(fromScan
      ? { title: 'Discard this label?', message: "The photo and what you've typed won't be kept." }
      : {}),
  });

  const numbers = {
    grams: within(parseNumber(grams), MAX_SERVING_GRAMS),
    calories: showCalories ? within(parseNumber(calories), MAX_KCAL) : null,
    protein: within(parseNumber(protein), MAX_GRAMS),
    carbs: within(parseNumber(carbs), MAX_GRAMS),
    fat: within(parseNumber(fat), MAX_GRAMS),
  };
  const wrong =
    (typed(grams) && numbers.grams === null) ||
    (showCalories && typed(calories) && numbers.calories === null) ||
    (typed(protein) && numbers.protein === null) ||
    (typed(carbs) && numbers.carbs === null) ||
    (typed(fat) && numbers.fat === null);
  const anyNumber =
    numbers.calories !== null || numbers.protein !== null || numbers.carbs !== null || numbers.fat !== null;
  const canAdd = !busy && !wrong && name.trim() !== '' && anyNumber;

  const food: CustomFood = {
    id: saved?.id ?? '',
    name: name.trim(),
    servingLabel: serving.trim() || '1 serving',
    servingGrams: numbers.grams,
    // Calories hidden in Just meals keep what a saved food already had.
    perServing: {
      calories: numbers.calories ?? (showCalories ? 0 : (saved?.perServing.calories ?? 0)),
      protein: numbers.protein ?? 0,
      carbs: numbers.carbs ?? 0,
      fat: numbers.fat ?? 0,
    },
    photoUri: photo,
  };
  const totals = customItem(food, servings, null).nutrients;

  const add = () =>
    run(async () => {
      saving.current = true;
      try {
        // A retry after a failed log updates the food it already saved rather than adding another.
        const id = save ? (await saveCustomFood(db, { ...food, id: foodId.current ?? undefined })).id : null;
        if (id) {
          foodId.current = id;
          savedPhoto.current = photo;
        }
        await log.add({ ...entryOf(when, customItem(food, servings, id)), photoUri: photo });
      } catch {
        Alert.alert("Couldn't save that", 'Nothing was logged. Check your phone has space, then try again.');
        return;
      } finally {
        saving.current = false;
      }
      logged.current = true;
      allowLeave();
      router.dismissTo('/food');
    });

  return (
    <SafeAreaView edges={photo ? ['bottom'] : ['top', 'bottom']} style={[foodStyles.screen, styles.screen]}>
      <ScrollView keyboardShouldPersistTaps="handled">
        {photo ? (
          <PhotoHeader photo={photo} label="Your photo of the nutrition label" onRetake={() => setRetaking(true)} />
        ) : null}
        <View style={[foodStyles.content, photo && styles.overPhoto]}>
          {photo ? null : <BackButton />}
          <View style={styles.titleBlock}>
            <TextInput
              maxFontSizeMultiplier={TEXT_GROWTH}
              accessibilityLabel="Food name"
              value={name}
              onChangeText={setName}
              placeholder="What is it?"
              placeholderTextColor={colors.textFaint}
              style={styles.name}
            />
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

          <View style={[foodStyles.card, styles.amount]}>
            <Text maxFontSizeMultiplier={TEXT_GROWTH} style={styles.amountLabel}>
              Amount
            </Text>
            <View style={styles.stepper}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Less"
                onPress={() => setServings(stepServings(servings, -1))}
                style={styles.step}>
                <Svg width={18} height={18} viewBox="0 0 24 24">
                  <Path d="M5 12h14" stroke={colors.text} strokeWidth={2.4} strokeLinecap="round" />
                </Svg>
              </Pressable>
              <Text maxFontSizeMultiplier={TEXT_GROWTH} style={styles.servings}>
                {servingsLabel(servings, food.servingLabel, food.servingGrams)}
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="More"
                onPress={() => setServings(stepServings(servings, 1))}
                style={styles.step}>
                <PlusIcon color={colors.text} />
              </Pressable>
            </View>
          </View>

          <MealTotals totals={totals} />

          <View style={styles.section}>
            <Text maxFontSizeMultiplier={TEXT_GROWTH} accessibilityRole="header" style={styles.heading}>
              From the label
            </Text>
            <View style={styles.row}>
              <Field label="Serving size" value={serving} onChangeText={setServing} placeholder="1 serving" style={styles.half} />
              <Field label="Grams per serving" value={grams} onChangeText={setGrams} unit="g" numeric style={styles.half} />
            </View>
            {showCalories ? (
              <Field label="Calories" value={calories} onChangeText={setCalories} unit="kcal" numeric big />
            ) : null}
            <View style={styles.row}>
              <Field label="Protein" value={protein} onChangeText={setProtein} unit="g" numeric style={styles.third} />
              <Field label="Carbs" value={carbs} onChangeText={setCarbs} unit="g" numeric style={styles.third} />
              <Field label="Fat" value={fat} onChangeText={setFat} unit="g" numeric style={styles.third} />
            </View>
          </View>

          <Checkbox checked={save} label="Save to my foods" onChange={setSave} />
        </View>
      </ScrollView>

      <View style={styles.footer}>
        <Button title={`Add to ${SLOT_LABELS[when.slot].toLowerCase()}`} disabled={!canAdd} onPress={add} />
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
      <PhotoSourceSheet
        visible={retaking}
        title="Retake"
        onClose={() => setRetaking(false)}
        onPicked={(next) => {
          if (isNew(photo)) deletePhoto(photo);
          setPhoto(next);
          // The route keeps the new photo too, so a redraw (a text-size change) starts from it.
          router.setParams({ photo: next });
          setRetaking(false);
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: {
    backgroundColor: colors.surface,
  },
  overPhoto: {
    marginTop: -26,
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    backgroundColor: colors.surface,
  },
  titleBlock: {
    gap: 10,
  },
  name: {
    padding: 0,
    fontFamily: fonts.headingHeavy,
    fontSize: 28,
    color: colors.text,
  },
  pill: {
    alignSelf: 'flex-start',
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 14,
    borderRadius: 999,
    backgroundColor: colors.background,
  },
  pillText: {
    fontFamily: fonts.bodyBold,
    fontSize: 14,
    color: colors.text,
  },
  amount: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    minHeight: 64,
    paddingLeft: 18,
    paddingRight: 8,
  },
  amountLabel: {
    fontFamily: fonts.bodySemiBold,
    fontSize: 16,
    color: colors.text,
  },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  step: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.background,
  },
  servings: {
    minWidth: 104,
    textAlign: 'center',
    fontFamily: fonts.bodyBold,
    fontSize: 16,
    color: colors.text,
  },
  section: {
    gap: 10,
  },
  heading: {
    fontFamily: fonts.heading,
    fontSize: 20,
    color: colors.text,
  },
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  half: {
    flexGrow: 1,
    flexBasis: 140,
  },
  third: {
    flexGrow: 1,
    flexBasis: 96,
  },
  footer: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 8,
    borderTopWidth: 1,
    borderTopColor: colors.surfaceMuted,
    backgroundColor: colors.surface,
  },
});
