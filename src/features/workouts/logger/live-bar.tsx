import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { coachColors, colors, fonts, MAX_TEXT_GROWTH } from '@/constants/theme';
import { useDbVersion } from '@/lib/db/changes';
import { useOptionalDb } from '@/lib/db/context';
import type { Db } from '@/lib/db/types';

import { loadRest, remaining, REST_CHANGED, type Rest } from '../data/rest-timer';
import { useOptionalWorkouts } from '../data/store';
import { formatClock, useElapsed, useSecondTick } from './use-elapsed';

const TINT = coachColors.rex;

function ChevronUp() {
  return (
    <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke={TINT.text} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round">
      <Path d="M6 15l6-6 6 6" />
    </Svg>
  );
}

/** The rest, read again whenever it changes, counting down each second while it runs. */
function useRest(db: Db): Rest {
  const version = useDbVersion([REST_CHANGED]);
  const [rest, setRest] = useState<Rest>(null);
  useEffect(() => {
    let current = true;
    loadRest(db)
      .catch(() => null)
      .then((saved) => {
        if (current) setRest(saved);
      });
    return () => {
      current = false;
    };
  }, [db, version]);
  return rest;
}

function RestLeft({ rest }: { rest: NonNullable<Rest> }) {
  const now = useSecondTick();
  const left = remaining(rest, now);
  if (left <= 0) return null;
  return (
    <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.rest}>
      {`Rest ${formatClock(left)}`}
    </Text>
  );
}

function Bar({ db, name, startedAt }: { db: Db; name: string; startedAt: string }) {
  const elapsed = useElapsed(startedAt);
  const rest = useRest(db);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${name} in progress, ${elapsed}`}
      accessibilityHint="Opens the workout"
      onPress={() => router.push('/workout')}
      style={({ pressed }) => [styles.bar, pressed && styles.pressed]}>
      <View style={styles.dot} />
      <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} numberOfLines={1} style={styles.name}>
        {name}
      </Text>
      <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.elapsed}>
        {elapsed}
      </Text>
      {rest ? <RestLeft rest={rest} /> : null}
      <ChevronUp />
    </Pressable>
  );
}

/**
 * The workout in progress, minimised: a slim bar above the tabs with its name, time and any rest.
 * Nothing when no workout is running, or where there's no workouts store (tab bar tests).
 */
export function LiveBar() {
  const live = useOptionalWorkouts()?.live;
  const db = useOptionalDb();
  if (!live || !db) return null;
  return <Bar db={db} name={live.name} startedAt={live.startedAt} />;
}

const styles = StyleSheet.create({
  bar: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderTopWidth: 1,
    borderColor: colors.border,
    backgroundColor: TINT.wash,
  },
  pressed: {
    opacity: 0.85,
  },
  dot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: colors.success,
  },
  name: {
    flex: 1,
    fontFamily: fonts.bodyExtraBold,
    fontSize: 15,
    color: colors.text,
  },
  elapsed: {
    fontFamily: fonts.bodyExtraBold,
    fontSize: 15,
    fontVariant: ['tabular-nums'],
    color: TINT.text,
  },
  rest: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
    overflow: 'hidden',
    backgroundColor: colors.surface,
    fontFamily: fonts.bodyExtraBold,
    fontSize: 13,
    fontVariant: ['tabular-nums'],
    color: TINT.text,
  },
});
