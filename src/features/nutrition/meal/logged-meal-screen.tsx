import { Image } from 'expo-image';
import { router, useLocalSearchParams, useNavigation } from 'expo-router';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import { Button } from '@/components/ui/button';
import { colors, fonts } from '@/constants/theme';
import { withCommas } from '@/features/onboarding/plan';
import { useDb } from '@/lib/db/context';

import { BackButton } from '../add/back-button';
import { Toast } from '../home/undo-toast';
import { PortionTiles } from '../foods/portion-tiles';
import { scaleLabel } from '../foods/portions';
import { copyToNow } from '../log/copy';
import { clockWithHalf, dayLabel, SLOT_LABELS, useToday } from '../log/dates';
import { UNDO_MS, UNDO_SCREEN_READER_MS, useEntry, useFoodLog } from '../log/store';
import { entryTotals } from '../log/totals';
import type { LogEntry, LogItem } from '../log/types';
import { isSameMeal, listSavedMeals, mealFromLog, saveSavedMeal } from '../meals/saved-meals';
import { ServingsSheet } from '../meals/servings-sheet';
import { photoSource } from '../photos/photos';
import { useShowCalories } from '../settings-store';
import { food, TEXT_GROWTH } from '../styles';
import { useBusy } from '@/lib/use-busy';

import { MealItems } from './meal-items';
import { MealMenu, MoreButton } from './meal-menu';
import { MealTotals } from './meal-totals';
import { PortionSwitch } from './portion-switch';
import { WhenSheet } from './when-sheet';

/** The servings tiles of a logged saved meal, as on the canvas. */
const SERVING_TILES = [0.5, 1, 2];

/** How long "Saved" (or "Saved to my meals") shows after a save. */
const SAVED_MS = 1500;

/** The latest change, and the stored meal it was made over. */
type Pending = { entry: LogEntry; over: LogEntry };

/** A small pencil: the name beside it can be changed. */
function PencilIcon() {
  return (
    <Svg width={18} height={18} viewBox="0 0 24 24">
      <Path
        d="M4 20h4L18.5 9.5a2.1 2.1 0 0 0-4-4L4 16v4zM13.5 6.5l4 4"
        fill="none"
        stroke={colors.textMuted}
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

/** "Today · Lunch · 12:40 PM". */
export function whenLabel(entry: Pick<LogEntry, 'day' | 'slot' | 'time'>, today: string) {
  const day = dayLabel(entry.day, today).split(',')[0];
  const shortDay = day === 'Today' || day === 'Yesterday' ? day : dayLabel(entry.day, today);
  return `${shortDay} · ${SLOT_LABELS[entry.slot]} · ${clockWithHalf(entry.time)}`;
}

/**
 * A logged meal, to fix: name, how much was eaten, each food's amount. Each change saves as it's
 * made, so leaving never loses anything.
 */
export default function LoggedMealScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const navigation = useNavigation();
  const { entry: stored, error } = useEntry(id);
  const today = useToday();
  const log = useFoodLog();
  const { busy, run } = useBusy();
  // While changes save, the screen shows the latest; once they've landed and the meal has been
  // read again, it shows what's stored.
  const [pending, setPending] = useState<Pending | null>(null);
  const [saving, setSaving] = useState(0);
  // "Saved", or "Saved to my meals", for a moment after it happens.
  const [status, setStatus] = useState<string | null>(null);
  const savedTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(savedTimer.current), []);
  // The food just removed, offered back for a few seconds.
  const [removed, setRemoved] = useState<{ item: LogItem; index: number } | null>(null);
  const undoTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(undoTimer.current), []);
  // The name as it's being typed; null when it isn't.
  const [typedName, setTypedName] = useState<string | null>(null);
  const nameField = useRef<TextInput>(null);
  const [choosingWhen, setChoosingWhen] = useState(false);
  const [choosingServings, setChoosingServings] = useState(false);
  const [savedToMeals, setSavedToMeals] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const db = useDb();
  const showCalories = useShowCalories();

  // Saved on an earlier visit: the same name and foods are already in Your meals.
  const [savedBefore, setSavedBefore] = useState<{ id: string; saved: boolean } | null>(null);
  useEffect(() => {
    if (!stored || stored.savedMealId) return;
    let live = true;
    const asSaved = mealFromLog({
      ...stored,
      items: stored.items.map(({ id: _id, entryId: _entryId, ...item }) => item),
    });
    listSavedMeals(db, stored.name).then(
      (meals) => live && setSavedBefore({ id: stored.id, saved: meals.some((m) => isSameMeal(m, asSaved)) }),
      // Not knowing just leaves the button on.
      () => {},
    );
    return () => {
      live = false;
    };
  }, [db, stored]);

  const entry = stored && pending && (saving > 0 || pending.over === stored) ? pending.entry : stored;
  // The meal as last read, for a save that lands after a newer read than the one it was made over.
  const latestStored = useRef(stored);
  useEffect(() => {
    latestStored.current = stored;
  }, [stored]);

  const flash = (message: string) => {
    setStatus(message);
    clearTimeout(savedTimer.current);
    savedTimer.current = setTimeout(() => setStatus(null), SAVED_MS);
    AccessibilityInfo.announceForAccessibility(message);
  };

  // Saves a change at once. One that changes nothing writes nothing.
  const apply = (changes: Partial<LogEntry>) => {
    if (!stored || !entry) return;
    const next = { ...entry, ...changes };
    if (JSON.stringify(next) === JSON.stringify(entry)) return;
    setPending({ entry: next, over: stored });
    setSaving((n) => n + 1);
    log.save(next).then(
      () => {
        setSaving((n) => n - 1);
        // Shown until the meal is read again after this save, not after an earlier one.
        setPending((was) => was && { ...was, over: latestStored.current ?? was.over });
        flash('Saved');
      },
      () => {
        setSaving((n) => n - 1);
        setPending(null);
        // A removal that didn't stick has nothing to undo.
        setRemoved((was) => (was && stored.items.some((i) => i.id === was.item.id) ? null : was));
        Alert.alert("Couldn't save that", 'The meal is as it was. Check your phone has space, then try again.');
      },
    );
  };

  // Takes a food out at once, with Undo.
  const removeItem = (item: LogItem) => {
    if (!entry) return;
    const index = entry.items.findIndex((i) => i.id === item.id);
    apply({ items: entry.items.filter((i) => i.id !== item.id) });
    setRemoved({ item, index });
    clearTimeout(undoTimer.current);
    AccessibilityInfo.announceForAccessibility(`${item.name} removed. Undo is available.`);
    AccessibilityInfo.isScreenReaderEnabled()
      .catch(() => false)
      .then((reader) => {
        undoTimer.current = setTimeout(() => setRemoved(null), reader ? UNDO_SCREEN_READER_MS : UNDO_MS);
      });
  };
  // Puts the food back where it was in the meal as it is now, so later changes stay.
  const undoRemove = () => {
    if (!removed || !entry) return;
    clearTimeout(undoTimer.current);
    setRemoved(null);
    if (entry.items.some((i) => i.id === removed.item.id)) return;
    const items = [...entry.items];
    items.splice(Math.min(removed.index, items.length), 0, removed.item);
    apply({ items });
  };

  // A typed name saves when typing ends, or when the screen is left mid-word. A blank one keeps
  // the name it had.
  const commitName = () => {
    if (typedName === null || !entry) return;
    setTypedName(null);
    const name = typedName.trim();
    if (name) apply({ name });
  };
  const leave = useEffectEvent(() => commitName());
  useEffect(() => navigation.addListener('beforeRemove', () => leave()), [navigation]);

  if (stored === undefined) return <SafeAreaView style={food.screen} />;
  if (stored === null || !entry) {
    return (
      <SafeAreaView edges={['top']} style={food.screen}>
        <View style={food.content}>
          <BackButton />
          <Text maxFontSizeMultiplier={TEXT_GROWTH} style={food.muted}>
            {error ? "Couldn't load this meal" : 'This meal was deleted.'}
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  const totals = entryTotals(entry);

  // Each action runs once however fast it's tapped, says so if it fails, and closes if it worked.
  const act = (action: () => Promise<unknown>) =>
    run(async () => {
      try {
        await action();
      } catch {
        Alert.alert("Couldn't save that", 'Nothing changed. Check your phone has space, then try again.');
        return;
      }
      router.back();
    });
  // Keeps what was eaten (one serving) to log again from Your meals.
  const saveToMeals = () =>
    run(async () => {
      try {
        await saveSavedMeal(
          db,
          mealFromLog({
            ...entry,
            name: (typedName ?? entry.name).trim() || entry.name,
            items: entry.items.map(({ id: _id, entryId: _entryId, ...item }) => item),
          }),
        );
        setSavedToMeals(true);
        setMenuOpen(false);
        flash('Saved to my meals');
      } catch {
        Alert.alert("Couldn't save that", 'Check your phone has space, then try again.');
      }
    });

  const alreadySaved = savedToMeals || (savedBefore?.id === stored.id && savedBefore.saved);

  // A saved meal's own foods are a serving's share and change by servings; extras added this
  // time count as they are.
  const isSaved = entry.savedMealId !== null;
  const extras = entry.items.filter((item) => item.extra);
  const serving = entryTotals({ ...entry, servings: 1, portion: 1, items: entry.items.filter((i) => !i.extra) });
  const servingTile = (n: number) => {
    const label = scaleLabel('1 serving', n);
    const detail = showCalories
      ? `${withCommas(Math.round(serving.calories * n))} kcal`
      : `${Math.round(serving.protein * n)} g protein`;
    return { label, size: n, detail, accessibilityLabel: `${label}, ${detail}` };
  };
  const logAgain = () => act(() => log.add(copyToNow(entry)));
  const remove = () => act(() => log.remove(entry.id, entry.name));

  return (
    // Its own gesture root, so a food's row can swipe to Remove. Top only: the tab bar sits below.
    <GestureHandlerRootView style={styles.fill}>
      <SafeAreaView edges={['top']} style={food.screen}>
        <ScrollView contentContainerStyle={food.content}>
          <View style={styles.top}>
            <BackButton />
            <Text maxFontSizeMultiplier={TEXT_GROWTH} accessibilityLiveRegion="polite" style={styles.saved}>
              {status ?? ''}
            </Text>
            <MoreButton onPress={() => setMenuOpen(true)} />
          </View>
          {entry.photoUri ? (
            <Image
              source={{ uri: photoSource(entry.photoUri) ?? undefined }}
              style={styles.photo}
              contentFit="cover"
              accessibilityLabel="Your photo of this meal"
            />
          ) : null}

          <View style={styles.titleBlock}>
            <View style={styles.nameRow}>
              <TextInput
                ref={nameField}
                maxFontSizeMultiplier={TEXT_GROWTH}
                accessibilityLabel="Meal name"
                accessibilityHint="Rename this meal"
                value={typedName ?? entry.name}
                onChangeText={setTypedName}
                onEndEditing={commitName}
                returnKeyType="done"
                style={styles.name}
              />
              {/* Says the name can be changed; a tap starts typing. VoiceOver has the hint instead. */}
              <Pressable
                accessible={false}
                hitSlop={10}
                onPress={() => nameField.current?.focus()}
                style={styles.pencil}>
                <PencilIcon />
              </Pressable>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityHint="Change the day, meal or time"
              onPress={() => setChoosingWhen(true)}
              style={styles.pill}>
              <Text maxFontSizeMultiplier={TEXT_GROWTH} style={styles.pillText}>{whenLabel(entry, today)}</Text>
              <Svg width={14} height={14} viewBox="0 0 24 24">
                <Path
                  d="M9 6l6 6-6 6"
                  fill="none"
                  stroke={colors.textMuted}
                  strokeWidth={2.6}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </Svg>
            </Pressable>
          </View>

          {isSaved ? (
            <View style={styles.servings}>
              <Text maxFontSizeMultiplier={TEXT_GROWTH} style={styles.servingsLabel}>
                How much did you have?
              </Text>
              <PortionTiles
                tiles={SERVING_TILES.map(servingTile)}
                selected={SERVING_TILES.indexOf(entry.servings ?? 1)}
                onSelect={(i) => apply({ servings: SERVING_TILES[i] })}
              />
              <Pressable accessibilityRole="button" onPress={() => setChoosingServings(true)} style={styles.other}>
                <Text maxFontSizeMultiplier={TEXT_GROWTH} style={styles.otherText}>
                  Other amount
                </Text>
              </Pressable>
            </View>
          ) : (
            <PortionSwitch value={entry.portion} onChange={(portion) => apply({ portion })} />
          )}

          <MealTotals totals={totals} />

          <MealItems
            items={isSaved ? extras : entry.items}
            heading={isSaved ? 'Added this time' : undefined}
            onChange={(items) =>
              apply({ items: isSaved ? [...entry.items.filter((i) => !i.extra), ...items] : items })
            }
            onAddItem={() => router.push({ pathname: '/log/search', params: { addTo: entry.id } })}
            onRemove={removeItem}
            swipeToRemove
          />

          {/* After the meal it repeats, where the thumb is; Search's Recent re-logs in one tap too. */}
          <Button title="Log again" variant="secondary" disabled={busy} onPress={logAgain} />
        </ScrollView>


        <MealMenu
          visible={menuOpen}
          name={entry.name}
          saveToMeals={isSaved ? null : alreadySaved ? 'saved' : 'save'}
          busy={busy}
          onSaveToMeals={saveToMeals}
          onDelete={() => {
            setMenuOpen(false);
            remove();
          }}
          onClose={() => setMenuOpen(false)}
        />
        <ServingsSheet
          visible={choosingServings}
          servings={entry.servings ?? 1}
          onClose={() => setChoosingServings(false)}
          onDone={(servings) => {
            apply({ servings });
            setChoosingServings(false);
          }}
        />
        <WhenSheet
          visible={choosingWhen}
          value={{ day: entry.day, slot: entry.slot, time: entry.time }}
          today={today}
          onClose={() => setChoosingWhen(false)}
          onDone={(when) => {
            apply(when);
            setChoosingWhen(false);
          }}
        />
        {removed ? <Toast text={`${removed.item.name} removed`} onUndo={undoRemove} /> : null}
      </SafeAreaView>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  fill: {
    flex: 1,
  },
  top: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  saved: {
    flex: 1,
    textAlign: 'center',
    fontFamily: fonts.bodySemiBold,
    fontSize: 14,
    color: colors.textMuted,
  },
  servings: {
    gap: 10,
  },
  servingsLabel: {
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
  photo: {
    height: 220,
    borderRadius: 22,
  },
  titleBlock: {
    gap: 10,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  name: {
    flexShrink: 1,
    padding: 0,
    fontFamily: fonts.headingHeavy,
    fontSize: 28,
    lineHeight: 34,
    color: colors.text,
  },
  pencil: {
    padding: 4,
  },
  pill: {
    alignSelf: 'flex-start',
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    justifyContent: 'center',
    paddingHorizontal: 14,
    borderRadius: 999,
    backgroundColor: colors.surfaceMuted,
  },
  pillText: {
    fontFamily: fonts.bodyBold,
    fontSize: 14,
    color: colors.text,
  },
});
