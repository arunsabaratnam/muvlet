import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Circle, Path } from 'react-native-svg';

import { colors, fonts } from '@/constants/theme';
import { useDb } from '@/lib/db/context';

import { MealThumb } from '../home/meal-row';
import { Kcal } from '../kcal';
import { copyToNow } from '../log/copy';
import { addDays, today } from '../log/dates';
import { recentEntries } from '../log/repo';
import { useFoodLog } from '../log/store';
import { entryTotals } from '../log/totals';
import type { LogEntry } from '../log/types';
import { food, TEXT_GROWTH } from '../styles';
import { useBusy } from '../use-busy';

import { CloseButton } from './close-button';

/** How far back Recent looks. */
const RECENT_DAYS = 14;

function PlusIcon({ color = colors.primaryPressed }: { color?: string }) {
  return (
    <Svg width={20} height={20} viewBox="0 0 24 24">
      <Path d="M12 5v14M5 12h14" stroke={color} strokeWidth={2.4} strokeLinecap="round" />
    </Svg>
  );
}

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

/** Find something to log: recent meals for now, and Quick add for anything else. */
export default function SearchScreen() {
  const { day } = useLocalSearchParams<{ day?: string }>();
  const log = useFoodLog();
  const recent = useRecent();
  const [query, setQuery] = useState('');
  const matching = recent.filter((entry) =>
    entry.name.toLowerCase().includes(query.trim().toLowerCase()),
  );

  const { busy, run } = useBusy();
  const relog = (entry: LogEntry) =>
    run(async () => {
      try {
        await log.add(copyToNow(entry, new Date(), day));
      } catch {
        Alert.alert("Couldn't save that", 'Nothing was logged. Check your phone has space, then try again.');
        return;
      }
      router.back();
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
            <TextInput maxFontSizeMultiplier={TEXT_GROWTH}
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
          </View>
        </View>

        <Pressable
          accessibilityRole="button"
          onPress={() =>
            router.push({
              pathname: '/log/quick-add',
              params: day ? { name: query.trim(), day } : { name: query.trim() },
            })
          }
          style={styles.quickAdd}>
          <PlusIcon />
          <Text maxFontSizeMultiplier={TEXT_GROWTH} style={styles.quickAddText}>Quick add calories</Text>
        </Pressable>

        {matching.length ? (
          <View style={styles.section}>
            <Text maxFontSizeMultiplier={TEXT_GROWTH} style={styles.sectionLabel}>Recent</Text>
            <View style={[food.card, styles.list]}>
              {matching.map((entry, i) => {
                const totals = entryTotals(entry);
                return (
                  <View
                    key={entry.id}
                    style={[styles.row, i < matching.length - 1 && styles.divider]}>
                    <MealThumb uri={entry.photoUri} size={50} />
                    <View style={styles.middle}>
                      <Text maxFontSizeMultiplier={TEXT_GROWTH} style={styles.name} numberOfLines={1}>
                        {entry.name}
                      </Text>
                      <View style={styles.meta}>
                        <Kcal value={totals.calories} style={styles.metaText} />
                        <Text maxFontSizeMultiplier={TEXT_GROWTH} style={styles.metaText}>{`${Math.round(totals.protein)} g protein`}</Text>
                      </View>
                    </View>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Add ${entry.name}`}
                      accessibilityState={{ disabled: busy }}
                      disabled={busy}
                      onPress={() => relog(entry)}
                      style={({ pressed }) => [styles.add, pressed && styles.addPressed]}>
                      <PlusIcon />
                    </Pressable>
                  </View>
                );
              })}
            </View>
          </View>
        ) : null}
      </ScrollView>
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
  sectionLabel: {
    fontFamily: fonts.bodyBold,
    fontSize: 14,
    color: colors.textSoft,
  },
  list: {
    overflow: 'hidden',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 10,
    paddingLeft: 14,
    paddingRight: 12,
  },
  divider: {
    borderBottomWidth: 1,
    borderBottomColor: colors.surfaceMuted,
  },
  middle: {
    flex: 1,
    gap: 3,
  },
  name: {
    fontFamily: fonts.bodySemiBold,
    fontSize: 16,
    color: colors.text,
  },
  meta: {
    flexDirection: 'row',
    gap: 8,
  },
  metaText: {
    fontFamily: fonts.body,
    fontSize: 14,
    color: colors.textMuted,
  },
  add: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: colors.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addPressed: {
    backgroundColor: colors.surfaceMuted,
  },
});
