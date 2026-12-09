import { router, useLocalSearchParams, useNavigation } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Circle, Path } from 'react-native-svg';

import { Button } from '@/components/ui/button';
import { colors, fonts } from '@/constants/theme';
import { useDb } from '@/lib/db/context';

import { customItem, searchCustomFoods, type CustomFood } from '../custom/custom-foods';
import { useFoodSearch } from '../foods/hooks';
import { entryForSavedMeal, listSavedMeals, perServing, type SavedMeal } from '../meals/saved-meals';
import { foodItem } from '../foods/portions';
import type { FoodHit } from '../foods/types';
import { MealThumb } from '../home/meal-row';
import { Kcal } from '../kcal';
import { copyToNow, entryOf, whenNow } from '../log/copy';
import { addDays, today } from '../log/dates';
import { recentEntries } from '../log/repo';
import { useFoodLog } from '../log/store';
import { entryTotals, itemNutrients } from '../log/totals';
import type { LogEntry } from '../log/types';
import { useOptionalMealDraft } from '../photos/meal-draft';
import { PhotoSourceSheet } from '../photos/photo-source-sheet';
import { useShowCalories } from '../settings-store';
import { food, TEXT_GROWTH } from '../styles';
import { useBusy } from '@/lib/use-busy';

import { CloseButton } from './close-button';
import { FoodRow, rowStyles } from './food-row';
import { PlusIcon } from './plus-icon';

/** A label-scan mark: corners around lines of text. */
function LabelIcon() {
  return (
    <Svg width={20} height={20} viewBox="0 0 24 24">
      <Path
        d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3M8 9h8M8 12h8M8 15h5"
        fill="none"
        stroke={colors.text}
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

/** How far back Recent looks. */
const RECENT_DAYS = 14;

function useRecent() {
  const db = useDb();
  const { version } = useFoodLog();
  const [recent, setRecent] = useState<LogEntry[]>([]);
  useEffect(() => {
    let live = true;
    recentEntries(db, addDays(today(), -RECENT_DAYS))
      .then((entries) => live && setRecent(entries))
      // Recent is a shortcut: if it can't be read, Quick add still works.
      .catch(() => live && setRecent([]));
    return () => {
      live = false;
    };
  }, [db, version]);
  return recent;
}

/** Saved meals whose names hold what's typed (all of them, newest first, with nothing typed). */
function useSavedMeals(typed: string) {
  const db = useDb();
  const navigation = useNavigation();
  const [found, setFound] = useState<{ typed: string; meals: SavedMeal[] }>({ typed: '\u0000', meals: [] });
  const [reads, setReads] = useState(0);
  // Read again when Search comes back into view: a meal may have been edited meanwhile.
  useEffect(() => navigation.addListener('focus', () => setReads((n) => n + 1)), [navigation]);
  useEffect(() => {
    let live = true;
    listSavedMeals(db, typed)
      .then((meals) => live && setFound({ typed, meals }))
      .catch(() => live && setFound({ typed, meals: [] }));
    return () => {
      live = false;
    };
  }, [db, typed, reads]);
  // The last answer stays up while a newer one is read; `settled` says it's for what's typed.
  return { meals: found.meals, settled: found.typed === typed };
}

/** Saved foods whose names hold what's typed. */
function useCustomFoods(typed: string) {
  const db = useDb();
  const [found, setFound] = useState<{ typed: string; foods: CustomFood[] }>({ typed: '\u0000', foods: [] });
  useEffect(() => {
    let live = true;
    searchCustomFoods(db, typed)
      .then((foods) => live && setFound({ typed, foods }))
      // Your foods is a shortcut: the rest of Search works without it.
      .catch(() => live && setFound({ typed, foods: [] }));
    return () => {
      live = false;
    };
  }, [db, typed]);
  return { foods: typed ? found.foods : [], settled: found.typed === typed };
}

/**
 * Where a recent meal of a single food opens: a saved label food's label, or a database food's
 * page at the amount logged. Null for anything else.
 */
function singleFood(entry: LogEntry) {
  const [item, ...rest] = entry.items;
  if (!item?.foodId || rest.length) return null;
  if (item.foodId.startsWith('custom:')) return { kind: 'label' as const, id: item.foodId.slice(7) };
  return item.grams !== null ? { kind: 'food' as const, id: item.foodId, grams: item.grams } : null;
}

/**
 * Find something to log: recent meals, foods from the database, and Quick add for anything
 * else. With `addTo`, it finds a food to add to that logged meal instead ('draft': the photo
 * meal being put together).
 */
export default function SearchScreen() {
  const { day, addTo } = useLocalSearchParams<{ day?: string; addTo?: string }>();
  const log = useFoodLog();
  const showCalories = useShowCalories();
  const draft = useOptionalMealDraft();
  const recent = useRecent();
  // Which photo the sheet is for: a meal ("Snap it instead") or a nutrition label.
  const [photoFor, setPhotoFor] = useState<'meal' | 'label' | null>(null);
  const [query, setQuery] = useState('');
  const typed = query.trim();
  const { hits, status } = useFoodSearch(typed);
  const { foods: yours, settled: yoursSettled } = useCustomFoods(typed);
  const { meals: savedMeals, settled: mealsSettled } = useSavedMeals(typed);
  // The list follows the last query every part of Search has answered for, so it never empties
  // while new results load. Clearing the box answers at once.
  const answered =
    typed === '' || (status !== 'searching' && yoursSettled && (addTo !== undefined || mealsSettled));
  const [lastAnswered, setLastAnswered] = useState('');
  if (answered && lastAnswered !== typed) setLastAnswered(typed);
  const shown = answered ? typed : lastAnswered;
  // Rows kept from an older query can't be logged until the new answer replaces them.
  const stale = shown !== typed;
  const meals = addTo ? [] : savedMeals;
  const matching = addTo
    ? []
    : recent.filter((entry) => entry.name.toLowerCase().includes(shown.toLowerCase()));
  const shownFoods = shown ? yours : [];
  const shownHits = shown ? hits : [];
  // Only once every part of Search has answered for what's typed, so No match never flashes.
  const noMatch =
    typed !== '' &&
    status === 'done' &&
    yoursSettled &&
    (addTo !== undefined || mealsSettled) &&
    !hits.length &&
    !matching.length &&
    !yours.length &&
    !meals.length;

  const { busy, run } = useBusy();
  // Saves once however fast it's tapped, says so if it fails, and closes logging if it worked.
  const save = (action: () => Promise<unknown>) =>
    run(async () => {
      try {
        await action();
      } catch {
        Alert.alert("Couldn't save that", 'Nothing was logged. Check your phone has space, then try again.');
        return;
      }
      router.back();
    });
  const relog = (entry: LogEntry) => save(() => log.add(copyToNow(entry, new Date(), day)));
  // Logs an item now, or adds it to the meal being added to (a logged meal, or the photo meal).
  const addItem = (item: ReturnType<typeof foodItem>) =>
    save(() => {
      if (addTo === 'draft') return Promise.resolve(draft?.add(item));
      return addTo ? log.addItem(addTo, item) : log.add(entryOf(whenNow(day), item));
    });
  const addFood = (hit: FoodHit) => addItem(foodItem(hit, hit.portion.grams, hit.portion.label));
  const addSaved = (food: CustomFood) => addItem(customItem(food, 1, food.id));
  const logMeal = (meal: SavedMeal) => save(() => log.add(entryForSavedMeal(meal, 1, whenNow(day))));

  const openFood = (id: string, grams?: number) =>
    router.push({
      pathname: '/log/food/[id]',
      params: {
        id,
        ...(day ? { day } : {}),
        ...(addTo ? { addTo } : {}),
        ...(grams !== undefined ? { grams: String(grams) } : {}),
      },
    });
  const quickAdd = () =>
    router.push({
      pathname: '/log/quick-add',
      params: day ? { name: typed, day } : { name: typed },
    });

  return (
    <SafeAreaView edges={['top']} style={food.screen}>
      <ScrollView contentContainerStyle={food.content} keyboardShouldPersistTaps="handled">
        <View style={styles.top}>
          <CloseButton />
          <View style={styles.search}>
            <Svg width={20} height={20} viewBox="0 0 24 24">
              <Circle cx={11} cy={11} r={7} fill="none" stroke={colors.textMuted} strokeWidth={2.2} />
              <Path d="M20 20l-4-4" stroke={colors.textMuted} strokeWidth={2.2} strokeLinecap="round" />
            </Svg>
            <TextInput
              maxFontSizeMultiplier={TEXT_GROWTH}
              accessibilityLabel="Search foods"
              value={query}
              onChangeText={setQuery}
              placeholder="Search foods"
              placeholderTextColor={colors.textFaint}
              autoFocus
              autoCorrect={false}
              returnKeyType="search"
              style={styles.input}
            />
            {addTo ? null : (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Scan a label"
                onPress={() => setPhotoFor('label')}
                style={styles.scan}>
                <LabelIcon />
              </Pressable>
            )}
          </View>
        </View>

        {addTo ? null : (
          <Pressable accessibilityRole="button" onPress={quickAdd} style={styles.quickAdd}>
            <PlusIcon />
            <Text maxFontSizeMultiplier={TEXT_GROWTH} style={styles.quickAddText}>
              {showCalories ? 'Quick add calories' : 'Quick add'}
            </Text>
          </Pressable>
        )}

        {matching.length ? (
          <View style={styles.section}>
            <Text maxFontSizeMultiplier={TEXT_GROWTH} style={styles.sectionLabel}>
              Recent
            </Text>
            <View style={[food.card, styles.list]}>
              {matching.map((entry, i) => {
                const totals = entryTotals(entry);
                const single = singleFood(entry);
                return (
                  <View
                    key={entry.id}
                    style={[rowStyles.row, i < matching.length - 1 && rowStyles.divider]}>
                    <Pressable
                      accessibilityRole={single ? 'button' : undefined}
                      disabled={!single}
                      onPress={() => {
                        if (single?.kind === 'label')
                          router.push({
                            pathname: '/log/label',
                            params: day ? { food: single.id, day } : { food: single.id },
                          });
                        else if (single) openFood(single.id, single.grams);
                      }}
                      style={({ pressed }) => [rowStyles.open, pressed && rowStyles.pressed]}>
                      <MealThumb uri={entry.photoUri} size={50} />
                      <View style={rowStyles.middle}>
                        <Text maxFontSizeMultiplier={TEXT_GROWTH} style={rowStyles.name} numberOfLines={1}>
                          {entry.name}
                        </Text>
                        <View style={styles.meta}>
                          <Kcal value={totals.calories} style={rowStyles.meta} />
                          <Text maxFontSizeMultiplier={TEXT_GROWTH} style={rowStyles.meta}>
                            {`${Math.round(totals.protein)} g protein`}
                          </Text>
                        </View>
                      </View>
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Add ${entry.name}`}
                      accessibilityState={{ disabled: busy || stale }}
                      disabled={busy || stale}
                      onPress={() => relog(entry)}
                      style={({ pressed }) => [rowStyles.add, pressed && rowStyles.pressed]}>
                      <PlusIcon />
                    </Pressable>
                  </View>
                );
              })}
            </View>
          </View>
        ) : null}

        {addTo || (shown && !meals.length) ? null : (
          <View style={styles.section}>
            <View style={styles.sectionTop}>
              <Text maxFontSizeMultiplier={TEXT_GROWTH} style={styles.sectionLabel}>
                Your meals
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="New meal"
                onPress={() => router.push({ pathname: '/log/new-meal', params: day ? { day } : {} })}
                style={styles.newMeal}>
                <PlusIcon />
                <Text maxFontSizeMultiplier={TEXT_GROWTH} style={styles.quickAddText}>
                  New
                </Text>
              </Pressable>
            </View>
            {meals.length ? (
              <View style={[food.card, styles.list]}>
                {meals.map((meal, i) => (
                  <FoodRow
                    key={meal.id}
                    name={meal.name}
                    amountLabel="1 serving"
                    nutrients={perServing(meal)}
                    photo={meal.photoUri}
                    last={i === meals.length - 1}
                    busy={busy || stale}
                    onOpen={() =>
                      router.push({
                        pathname: '/log/saved-meal/[id]',
                        params: day ? { id: meal.id, day } : { id: meal.id },
                      })
                    }
                    onAdd={() => logMeal(meal)}
                  />
                ))}
              </View>
            ) : null}
          </View>
        )}

        {shownFoods.length ? (
          <View style={styles.section}>
            <Text maxFontSizeMultiplier={TEXT_GROWTH} style={styles.sectionLabel}>
              Your foods
            </Text>
            <View style={[food.card, styles.list]}>
              {shownFoods.map((saved, i) => (
                <FoodRow
                  key={saved.id}
                  name={saved.name}
                  amountLabel={saved.servingLabel}
                  nutrients={saved.perServing}
                  photo={saved.photoUri}
                  last={i === shownFoods.length - 1}
                  busy={busy || stale}
                  // Adding to a meal, a tap adds it too; otherwise it opens to log again.
                  onOpen={() =>
                    addTo
                      ? addSaved(saved)
                      : router.push({
                          pathname: '/log/label',
                          params: day ? { food: saved.id, day } : { food: saved.id },
                        })
                  }
                  onAdd={() => addSaved(saved)}
                />
              ))}
            </View>
          </View>
        ) : null}

        {shownHits.length ? (
          <View style={styles.section}>
            <Text maxFontSizeMultiplier={TEXT_GROWTH} style={styles.sectionLabel}>
              Foods
            </Text>
            <View style={[food.card, styles.list]}>
              {shownHits.map((hit, i) => (
                <FoodRow
                  key={hit.id}
                  name={hit.name}
                  amountLabel={hit.portion.label}
                  nutrients={itemNutrients(hit.per100g, hit.portion.grams)}
                  last={i === shownHits.length - 1}
                  // Rows left from the last query can't be added while the new one is searched.
                  busy={busy || stale || status === 'searching'}
                  onOpen={() => openFood(hit.id)}
                  onAdd={() => addFood(hit)}
                />
              ))}
            </View>
          </View>
        ) : null}

        {noMatch ? (
          <View style={[food.card, styles.noMatch]}>
            <Text maxFontSizeMultiplier={TEXT_GROWTH} style={styles.noMatchText}>
              {`No match for “${typed}”`}
            </Text>
            {addTo ? null : (
              <>
                <Button title={`Quick add “${typed}”`} onPress={quickAdd} />
                <Pressable accessibilityRole="button" onPress={() => setPhotoFor('meal')} style={styles.snap}>
                  <Text maxFontSizeMultiplier={TEXT_GROWTH} style={styles.quickAddText}>
                    Snap it instead
                  </Text>
                </Pressable>
              </>
            )}
          </View>
        ) : null}

        {typed && status === 'unavailable' ? (
          <Text maxFontSizeMultiplier={TEXT_GROWTH} style={food.muted}>
            Food search isn&apos;t available right now
          </Text>
        ) : null}
      </ScrollView>
      <PhotoSourceSheet
        visible={photoFor !== null}
        title={photoFor === 'label' ? 'Scan a label' : 'Snap a meal'}
        onClose={() => setPhotoFor(null)}
        onPicked={(photo) => {
          const forLabel = photoFor === 'label';
          setPhotoFor(null);
          if (forLabel) router.push({ pathname: '/log/label', params: day ? { photo, day } : { photo } });
          else
            router.push({
              pathname: '/log/photo-meal',
              params: day ? { photo, name: typed, day } : { photo, name: typed },
            });
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  top: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  search: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 50,
    paddingHorizontal: 14,
    borderRadius: 16,
    borderWidth: 2,
    borderColor: colors.primary,
    backgroundColor: colors.surface,
  },
  scan: {
    width: 44,
    height: 44,
    marginRight: -8,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.background,
  },
  input: {
    flex: 1,
    fontFamily: fonts.body,
    fontSize: 17,
    color: colors.text,
    padding: 0,
  },
  quickAdd: {
    alignSelf: 'flex-start',
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginVertical: -8,
  },
  quickAddText: {
    fontFamily: fonts.bodyBold,
    fontSize: 15,
    color: colors.primaryPressed,
  },
  section: {
    gap: 10,
  },
  sectionTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginVertical: -12,
  },
  newMeal: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  sectionLabel: {
    fontFamily: fonts.bodyBold,
    fontSize: 14,
    color: colors.textSoft,
  },
  list: {
    overflow: 'hidden',
  },
  meta: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  noMatch: {
    alignItems: 'stretch',
    gap: 16,
    paddingTop: 24,
  },
  snap: {
    alignSelf: 'center',
    minHeight: 44,
    justifyContent: 'center',
    marginTop: -6,
  },
  noMatchText: {
    textAlign: 'center',
    fontFamily: fonts.bodyBold,
    fontSize: 17,
    color: colors.text,
  },
});
