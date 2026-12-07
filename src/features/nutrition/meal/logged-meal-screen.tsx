import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/ui/button';
import { colors, fonts } from '@/constants/theme';

import { BackButton } from '../add/back-button';
import { PlusIcon } from '../add/plus-icon';
import { photoSource } from '../photos/photos';
import { Kcal } from '../kcal';
import { copyToNow } from '../log/copy';
import { clockLabel, dayLabel, SLOT_LABELS, useToday } from '../log/dates';
import { useEntry, useFoodLog } from '../log/store';
import { entryTotals, itemNutrients } from '../log/totals';
import type { LogEntry, LogItem } from '../log/types';
import { food, nutrientColors, TEXT_GROWTH } from '../styles';
import { useBusy } from '../use-busy';

import { AmountSheet } from './amount-sheet';
import { PortionSwitch } from './portion-switch';
import { WhenSheet } from './when-sheet';

/** The draft, plus any items added to the stored meal since editing began. */
function withAddedItems(draft: LogEntry, stored: LogEntry): LogEntry {
  const known = new Set(draft.items.map((item) => item.id));
  const added = stored.items.filter((item) => !known.has(item.id));
  return added.length ? { ...draft, items: [...draft.items, ...added] } : draft;
}

/** "Today · Lunch · 12:40". */
export function whenLabel(entry: Pick<LogEntry, 'day' | 'slot' | 'time'>, today: string) {
  const day = dayLabel(entry.day, today).split(',')[0];
  const shortDay = day === 'Today' || day === 'Yesterday' ? day : dayLabel(entry.day, today);
  return `${shortDay} · ${SLOT_LABELS[entry.slot]} · ${clockLabel(entry.time)}`;
}

/** A logged meal, to fix: name, how much was eaten, each food's amount. Saved only on "Save changes". */
export default function LoggedMealScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { entry: stored, error } = useEntry(id);
  const today = useToday();
  const log = useFoodLog();
  const { busy, run } = useBusy();
  const [draft, setDraft] = useState<LogEntry | null>(null);
  const [editing, setEditing] = useState<LogItem | null>(null);
  const [choosingWhen, setChoosingWhen] = useState(false);

  if (stored === undefined) return <SafeAreaView style={food.screen} />;
  if (stored === null) {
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

  // Foods added from Search while editing join the edits rather than being lost on save.
  const entry = draft ? withAddedItems(draft, stored) : stored;
  const totals = entryTotals(entry);
  const change = (changes: Partial<LogEntry>) => setDraft({ ...entry, ...changes });
  const setGrams = (item: LogItem, grams: number) =>
    change({
      items: entry.items.map((i) =>
        i.id === item.id && i.per100g ? { ...i, grams, nutrients: itemNutrients(i.per100g, grams) } : i,
      ),
    });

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
  // A blank name keeps the one it had.
  const save = () => act(() => log.save({ ...entry, name: entry.name.trim() || stored.name }));
  const logAgain = () => act(() => log.add(copyToNow(entry)));
  const remove = () => act(() => log.remove(entry.id, entry.name));

  return (
    // Top only: the tab bar already keeps the footer clear of the home indicator.
    <SafeAreaView edges={['top']} style={food.screen}>
      <ScrollView contentContainerStyle={food.content}>
        <BackButton />
        {entry.photoUri ? (
          <Image
            source={{ uri: photoSource(entry.photoUri) ?? undefined }}
            style={styles.photo}
            contentFit="cover"
            accessibilityLabel="Your photo of this meal"
          />
        ) : null}

        <View style={styles.titleBlock}>
          <TextInput maxFontSizeMultiplier={TEXT_GROWTH}
            accessibilityLabel="Meal name"
            value={entry.name}
            onChangeText={(name) => change({ name })}
            style={styles.name}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityHint="Change the day, meal or time"
            onPress={() => setChoosingWhen(true)}
            style={styles.pill}>
            <Text maxFontSizeMultiplier={TEXT_GROWTH} style={styles.pillText}>{whenLabel(entry, today)}</Text>
          </Pressable>
        </View>

        {entry.savedMealId ? null : (
          <PortionSwitch value={entry.portion} onChange={(portion) => change({ portion })} />
        )}

        <View style={[food.card, styles.totals]}>
          <Kcal value={totals.calories} style={styles.totalKcal} />
          <View style={styles.macros}>
            {(['protein', 'carbs', 'fat'] as const).map((key) => (
              <View key={key} style={styles.macro}>
                <View style={styles.macroLabelRow}>
                  <View style={[styles.dot, { backgroundColor: nutrientColors[key] }]} />
                  <Text maxFontSizeMultiplier={TEXT_GROWTH} style={styles.macroLabel}>{key[0].toUpperCase() + key.slice(1)}</Text>
                </View>
                <Text maxFontSizeMultiplier={TEXT_GROWTH} style={styles.macroValue}>{`${Math.round(totals[key])} g`}</Text>
              </View>
            ))}
          </View>
        </View>

        <View style={styles.items}>
          <Text maxFontSizeMultiplier={TEXT_GROWTH} accessibilityRole="header" style={styles.itemsHeading}>
            In this meal
          </Text>
          {entry.items.map((item) => (
            <View key={item.id} style={styles.item}>
              <Text maxFontSizeMultiplier={TEXT_GROWTH} style={styles.itemName}>{item.name}</Text>
              {item.grams !== null && item.per100g ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`${item.name} amount, ${item.grams} grams`}
                  onPress={() => setEditing(item)}
                  style={styles.amount}>
                  <Text maxFontSizeMultiplier={TEXT_GROWTH} style={styles.amountText}>{`${Math.round(item.grams)} g`}</Text>
                </Pressable>
              ) : null}
              <Kcal value={item.nutrients.calories} style={styles.itemKcal} />
            </View>
          ))}
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push({ pathname: '/log/search', params: { addTo: entry.id } })}
            style={styles.addItem}>
            <PlusIcon />
            <Text maxFontSizeMultiplier={TEXT_GROWTH} style={styles.addItemText}>
              Add item
            </Text>
          </Pressable>
        </View>

        <View style={styles.actions}>
          <View style={styles.action}>
            <Button title="Log again" variant="secondary" disabled={busy} onPress={logAgain} />
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ disabled: busy }}
            disabled={busy}
            onPress={remove}
            style={({ pressed }) => [styles.delete, pressed && styles.pressed]}>
            <Text maxFontSizeMultiplier={TEXT_GROWTH} style={styles.deleteText}>Delete meal</Text>
          </Pressable>
        </View>
      </ScrollView>

      <View style={styles.footer}>
        <Button title="Save changes" disabled={!draft || busy} onPress={save} />
      </View>

      <WhenSheet
        visible={choosingWhen}
        value={{ day: entry.day, slot: entry.slot, time: entry.time }}
        today={today}
        onClose={() => setChoosingWhen(false)}
        onDone={(when) => {
          change(when);
          setChoosingWhen(false);
        }}
      />

      <AmountSheet
        visible={editing !== null}
        name={editing?.name ?? ''}
        grams={editing?.grams ?? 0}
        onClose={() => setEditing(null)}
        onDone={(grams) => {
          if (editing) setGrams(editing, grams);
          setEditing(null);
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  addItem: {
    alignSelf: 'flex-start',
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  addItemText: {
    fontFamily: fonts.bodyBold,
    fontSize: 16,
    color: colors.primaryPressed,
  },
  pressed: {
    backgroundColor: colors.surfaceMuted,
  },
  photo: {
    height: 220,
    borderRadius: 22,
  },
  titleBlock: {
    gap: 10,
  },
  name: {
    padding: 0,
    fontFamily: fonts.headingHeavy,
    fontSize: 28,
    lineHeight: 34,
    color: colors.text,
  },
  pill: {
    alignSelf: 'flex-start',
    minHeight: 44,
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
  totals: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 16,
    paddingHorizontal: 18,
  },
  totalKcal: {
    fontFamily: fonts.headingHeavy,
    fontSize: 26,
    color: colors.text,
  },
  macros: {
    flexDirection: 'row',
    gap: 16,
  },
  macro: {
    gap: 3,
  },
  macroLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  macroLabel: {
    fontFamily: fonts.bodySemiBold,
    fontSize: 13,
    color: colors.textMuted,
  },
  macroValue: {
    fontFamily: fonts.bodyBold,
    fontSize: 16,
    color: colors.text,
  },
  items: {
    gap: 4,
  },
  itemsHeading: {
    marginBottom: 4,
    fontFamily: fonts.heading,
    fontSize: 20,
    color: colors.text,
  },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 60,
    borderBottomWidth: 1,
    borderBottomColor: colors.surfaceMuted,
  },
  itemName: {
    flex: 1,
    fontFamily: fonts.bodySemiBold,
    fontSize: 16,
    color: colors.text,
  },
  amount: {
    minHeight: 44,
    paddingHorizontal: 12,
    justifyContent: 'center',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.background,
  },
  amountText: {
    fontFamily: fonts.bodyBold,
    fontSize: 15,
    color: colors.text,
  },
  itemKcal: {
    width: 72,
    textAlign: 'right',
    fontFamily: fonts.body,
    fontSize: 15,
    color: colors.textMuted,
  },
  actions: {
    flexDirection: 'row',
    gap: 12,
  },
  action: {
    flex: 1,
  },
  delete: {
    flex: 1,
    minHeight: 56,
    borderRadius: 18,
    borderWidth: 2,
    borderBottomWidth: 4,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  deleteText: {
    fontFamily: fonts.bodyExtraBold,
    fontSize: 17,
    color: '#C42B30',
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
