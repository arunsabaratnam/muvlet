import { Image } from 'expo-image';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { colors, fonts } from '@/constants/theme';

import { Kcal } from '../kcal';
import { clockLabel, SLOT_LABELS } from '../log/dates';
import { entryTotals } from '../log/totals';
import type { LogEntry } from '../log/types';
import { photoSource } from '../photos/photos';
import { plateColors, TEXT_GROWTH } from '../styles';

/** The meal's photo, or an empty plate when there isn't one. `round` for the small stacked ones. */
export function MealThumb({ uri, size = 54, round }: { uri: string | null; size?: number; round?: boolean }) {
  return (
    <View
      style={[styles.thumb, { width: size, height: size }, round && [styles.round, { borderRadius: size / 2 }]]}>
      {uri ? (
        <Image
          testID="meal-photo"
          source={{ uri: photoSource(uri) ?? undefined }}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
        />
      ) : (
        <Svg width={size * 0.8} height={size * 0.8} viewBox="0 0 100 100">
          <Circle cx={50} cy={50} r={44} fill={colors.surface} stroke={plateColors.rim} strokeWidth={3} />
          <Circle cx={50} cy={50} r={30} fill="none" stroke={plateColors.food} strokeWidth={3} />
        </Svg>
      )}
    </View>
  );
}

/** One logged meal on the day: photo, name, meal and time, calories and protein. */
export function MealRow({ entry, onPress, last }: { entry: LogEntry; onPress: () => void; last?: boolean }) {
  const totals = entryTotals(entry);
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.row, !last && styles.divider, pressed && styles.pressed]}>
      <MealThumb uri={entry.photoUri} />
      <View style={styles.middle}>
        <Text maxFontSizeMultiplier={TEXT_GROWTH} style={styles.name} numberOfLines={1}>
          {entry.name}
        </Text>
        <Text maxFontSizeMultiplier={TEXT_GROWTH} style={styles.meta}>{`${SLOT_LABELS[entry.slot]} · ${clockLabel(entry.time)}`}</Text>
      </View>
      <View style={styles.end}>
        <Kcal value={totals.calories} style={styles.kcal} />
        <Text maxFontSizeMultiplier={TEXT_GROWTH} style={styles.meta}>{`${Math.round(totals.protein)} g protein`}</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 12,
    paddingHorizontal: 16,
  },
  divider: {
    borderBottomWidth: 1,
    borderBottomColor: colors.surfaceMuted,
  },
  pressed: {
    backgroundColor: colors.surfaceMuted,
  },
  round: {
    borderWidth: 2,
    borderColor: colors.surface,
  },
  thumb: {
    borderRadius: 15,
    overflow: 'hidden',
    backgroundColor: plateColors.backdrop,
    alignItems: 'center',
    justifyContent: 'center',
  },
  middle: {
    flex: 1,
    gap: 3,
  },
  end: {
    alignItems: 'flex-end',
    gap: 3,
  },
  name: {
    fontFamily: fonts.bodySemiBold,
    fontSize: 16,
    color: colors.text,
  },
  meta: {
    fontFamily: fonts.body,
    fontSize: 13.5,
    color: colors.textMuted,
  },
  kcal: {
    fontFamily: fonts.bodyBold,
    fontSize: 16,
    color: colors.text,
  },
});
