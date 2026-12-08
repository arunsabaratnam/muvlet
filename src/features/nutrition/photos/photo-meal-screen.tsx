import { router, useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/ui/button';
import { colors, fonts } from '@/constants/theme';
import { useDb } from '@/lib/db/context';

import { Checkbox } from '../checkbox';
import { whenNow } from '../log/copy';
import { dayLabel, slotFor, SLOT_LABELS, useToday } from '../log/dates';
import { useFoodLog } from '../log/store';
import { entryTotals } from '../log/totals';
import { MealItems } from '../meal/meal-items';
import { MealTotals } from '../meal/meal-totals';
import { PortionSwitch } from '../meal/portion-switch';
import { WhenSheet, type When } from '../meal/when-sheet';
import { mealFromLog, saveSavedMeal } from '../meals/saved-meals';
import { food, TEXT_GROWTH } from '../styles';
import { useLeaveGuard } from '../leave-guard';
import { useBusy } from '@/lib/use-busy';

import { useMealDraft } from './meal-draft';
import { PhotoHeader } from './photo-header';
import { PhotoSourceSheet } from './photo-source-sheet';
import { deletePhoto } from './photos';

type Params = { photo: string; day?: string; name?: string };

/**
 * A meal from a photo, put together by hand until photo recognition arrives: name it, say how
 * much was eaten, add what's on the plate, and log it. Leaving without logging lets the photo go.
 */
export default function PhotoMealScreen() {
  const params = useLocalSearchParams<Params>();
  const log = useFoodLog();
  const draft = useMealDraft();
  const current = useToday();
  const { busy, run } = useBusy();

  const [photo, setPhoto] = useState(params.photo);
  const [when, setWhen] = useState<When>(() => whenNow(params.day));
  const [name, setName] = useState(() => params.name ?? SLOT_LABELS[slotFor(new Date())]);
  const [portion, setPortion] = useState(1);
  const [choosingWhen, setChoosingWhen] = useState(false);
  const [retaking, setRetaking] = useState(false);
  const [saveToMeals, setSaveToMeals] = useState(false);
  const db = useDb();
  const logged = useRef(false);

  // Leaving always asks first, since the photo would go; once the screen really goes without
  // logging, the photo and the foods added go too.
  const { allowLeave } = useLeaveGuard(true, {
    onLeave: () => {
      if (logged.current) return;
      deletePhoto(photo);
      draft.clear();
    },
    title: 'Discard this meal?',
    message: "The photo and the foods you added won't be kept.",
  });

  const totals = entryTotals({
    ...when,
    id: 'draft',
    name,
    photoUri: photo,
    savedMealId: null,
    servings: null,
    portion,
    items: draft.items,
  });

  const logMeal = () =>
    run(async () => {
      const items = draft.items.map(({ id: _id, entryId: _entryId, ...item }) => item);
      const label = name.trim() || SLOT_LABELS[when.slot];
      try {
        // Kept to log again from Your meals: what was eaten, as one serving.
        if (saveToMeals) await saveSavedMeal(db, mealFromLog({ name: label, photoUri: photo, portion, items }));
        await log.add({
          ...when,
          name: label,
          photoUri: photo,
          savedMealId: null,
          servings: null,
          portion,
          items,
        });
      } catch {
        Alert.alert("Couldn't save that", 'Nothing was logged. Check your phone has space, then try again.');
        return;
      }
      logged.current = true;
      draft.clear();
      allowLeave();
      router.dismissTo('/food');
    });

  return (
    <SafeAreaView edges={['bottom']} style={[food.screen, styles.screen]}>
      <ScrollView keyboardShouldPersistTaps="handled">
        <PhotoHeader photo={photo} label="Your photo of this meal" onRetake={() => setRetaking(true)} />
        <View style={[food.content, styles.body]}>
          <View style={styles.titleBlock}>
            <TextInput
              maxFontSizeMultiplier={TEXT_GROWTH}
              accessibilityLabel="Meal name"
              value={name}
              onChangeText={setName}
              placeholder="What's this meal?"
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

          <PortionSwitch value={portion} onChange={setPortion} />
          <MealTotals totals={totals} />
          <MealItems
            items={draft.items}
            onChange={draft.update}
            onAddItem={() => router.push({ pathname: '/log/search', params: { addTo: 'draft' } })}
          />
          <Checkbox checked={saveToMeals} label="Save to my meals" onChange={setSaveToMeals} />
        </View>
      </ScrollView>

      <View style={styles.footer}>
        <Button title="Log meal" disabled={busy} onPress={logMeal} />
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
          deletePhoto(photo);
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
  body: {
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
  footer: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 8,
    borderTopWidth: 1,
    borderTopColor: colors.surfaceMuted,
    backgroundColor: colors.surface,
  },
});
