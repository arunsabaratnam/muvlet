import { router, useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type TextInput,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/ui/button';
import { colors, fonts } from '@/constants/theme';

import { dayLabel, slotFor, SLOT_LABELS, timeOf, today, useToday } from '../log/dates';
import { useFoodLog } from '../log/store';
import { WhenSheet, type When } from '../meal/when-sheet';
import { useShowCalories } from '../settings-store';
import { food, TEXT_GROWTH } from '../styles';
import { useLeaveGuard } from '../leave-guard';
import { useBusy } from '@/lib/use-busy';

import { BackButton } from './back-button';
import { CloseButton } from './close-button';
import { Field } from './field';
import { MAX_GRAMS, MAX_KCAL, parseNumber, within } from './parse';

/** Log a meal by its numbers: calories (unless Just meals), optionally protein, carbs, fat and a name. */
export default function QuickAddScreen() {
  const params = useLocalSearchParams<{ name?: string; day?: string }>();
  const showCalories = useShowCalories();
  const log = useFoodLog();
  const current = useToday();
  const { busy, run } = useBusy();
  const [choosingWhen, setChoosingWhen] = useState(false);
  const [when, setWhen] = useState<When>(() => {
    const now = new Date();
    return { day: params.day ?? today(now), slot: slotFor(now), time: timeOf(now) };
  });
  const [calories, setCalories] = useState('');
  const [protein, setProtein] = useState('');
  const [carbs, setCarbs] = useState('');
  const [fat, setFat] = useState('');
  const [name, setName] = useState(params.name ?? '');
  const [startedAt] = useState(when);
  // Leaving asks first once anything's typed or the meal or time changed (a name carried from
  // Search isn't something typed here).
  const changed =
    [calories, protein, carbs, fat].some((text) => text.trim() !== '') ||
    name.trim() !== (params.name ?? '').trim() ||
    JSON.stringify(when) !== JSON.stringify(startedAt);
  const { allowLeave } = useLeaveGuard(changed);
  const caloriesBox = useRef<TextInput>(null);
  // While the question is up, more taps on Add don't ask again (and can't log twice).
  const asking = useRef(false);

  const kcal = showCalories ? within(parseNumber(calories), MAX_KCAL) : null;
  const grams = {
    protein: within(parseNumber(protein), MAX_GRAMS),
    carbs: within(parseNumber(carbs), MAX_GRAMS),
    fat: within(parseNumber(fat), MAX_GRAMS),
  };
  // Anything typed must make sense; then calories, protein or a name is enough to log.
  const typedButWrong =
    (calories.trim() !== '' && kcal === null) ||
    (protein.trim() !== '' && grams.protein === null) ||
    (carbs.trim() !== '' && grams.carbs === null) ||
    (fat.trim() !== '' && grams.fat === null);
  const canAdd =
    !busy && !typedButWrong && (kcal !== null || grams.protein !== null || name.trim().length > 0);

  const save = () =>
    run(async () => {
      const label = name.trim() || 'Quick add';
      try {
        await log.add({
          ...when,
          name: label,
          photoUri: null,
          savedMealId: null,
          servings: null,
          portion: 1,
          items: [
            {
              foodId: null,
              name: label,
              grams: null,
              amountLabel: null,
              per100g: null,
              nutrients: {
                calories: kcal ?? 0,
                protein: grams.protein ?? 0,
                carbs: grams.carbs ?? 0,
                fat: grams.fat ?? 0,
              },
              fruitVegGrams: 0,
              extra: false,
            },
          ],
        });
      } catch {
        Alert.alert("Couldn't save that", 'Nothing was logged. Check your phone has space, then try again.');
        return;
      }
      // Back to Food, closing Search too.
      allowLeave();
      router.dismissTo('/food');
    });
  // An empty Calories box counts as 0 kcal, so ask before logging it that way.
  const add = () => {
    if (showCalories && calories.trim() === '') {
      if (asking.current) return;
      asking.current = true;
      Alert.alert('Log without calories?', 'This counts as 0 kcal toward today.', [
        {
          text: 'Add calories',
          style: 'cancel',
          onPress: () => {
            asking.current = false;
            caloriesBox.current?.focus();
          },
        },
        {
          text: 'Log anyway',
          onPress: () => {
            asking.current = false;
            return save();
          },
        },
      ]);
      return;
    }
    return save();
  };

  return (
    <SafeAreaView edges={['top', 'bottom']} style={food.screen}>
      <KeyboardAvoidingView
        style={styles.fill}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={food.content} keyboardShouldPersistTaps="handled">
          {router.canGoBack() ? <BackButton /> : <CloseButton />}
          <View style={styles.titleBlock}>
            <Text maxFontSizeMultiplier={TEXT_GROWTH} accessibilityRole="header" style={food.title}>
              Quick add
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

          {showCalories ? (
            <Field
              ref={caloriesBox}
              label="Calories"
              value={calories}
              onChangeText={setCalories}
              unit="kcal"
              numeric
              big
              autoFocus
            />
          ) : null}

          <View style={styles.optional}>
            <Text maxFontSizeMultiplier={TEXT_GROWTH} style={styles.optionalLabel}>Optional</Text>
            <View style={styles.macros}>
              <Field
                label="Protein"
                value={protein}
                onChangeText={setProtein}
                unit="g"
                numeric
                // In Just meals there's no Calories box, so Protein comes first.
                autoFocus={!showCalories}
                style={styles.macro}
              />
              {showCalories ? (
                <>
                  <Field label="Carbs" value={carbs} onChangeText={setCarbs} unit="g" numeric style={styles.macro} />
                  <Field label="Fat" value={fat} onChangeText={setFat} unit="g" numeric style={styles.macro} />
                </>
              ) : null}
            </View>
            <Field label="Name" value={name} onChangeText={setName} placeholder="What was it?" />
          </View>
        </ScrollView>
        <View style={styles.footer}>
          <Button title={`Add to ${SLOT_LABELS[when.slot].toLowerCase()}`} disabled={!canAdd} onPress={add} />
        </View>
      </KeyboardAvoidingView>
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
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  fill: {
    flex: 1,
  },
  titleBlock: {
    gap: 10,
  },
  pill: {
    alignSelf: 'flex-start',
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 14,
    borderRadius: 999,
    backgroundColor: '#E7ECF3',
  },
  pillText: {
    fontFamily: fonts.bodyBold,
    fontSize: 14,
    color: colors.text,
  },
  optional: {
    gap: 10,
  },
  optionalLabel: {
    fontFamily: fonts.bodyBold,
    fontSize: 14,
    color: colors.textSoft,
  },
  macros: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  macro: {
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
