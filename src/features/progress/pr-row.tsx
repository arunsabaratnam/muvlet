import { StyleSheet, Text, View } from 'react-native';

import { colors, fonts } from '@/constants/theme';

import { shortDay } from './history';
import type { PR } from './workouts';

export const NO_PRS = 'PRs show up from your second time doing a lift.';

type PRRowProps = {
  pr: PR;
  first: boolean;
  /** Also say the day it was set, as the full list does. */
  withDay?: boolean;
};

/** One best: the exercise on the left, the weight and reps on the right. */
export function PRRow({ pr, first, withDay = false }: PRRowProps) {
  return (
    <View
      accessible={withDay}
      accessibilityLabel={withDay ? `${pr.exercise}, ${pr.value}, ${shortDay(pr.day)}` : undefined}
      style={[styles.row, withDay && styles.rowTight, !first && styles.rule]}>
      <View style={styles.name}>
        <Text style={styles.exercise}>{pr.exercise}</Text>
        {withDay ? <Text style={styles.day}>{shortDay(pr.day)}</Text> : null}
      </View>
      <Text style={[styles.value, withDay && styles.valueStrong]}>{pr.value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingVertical: 13,
  },
  rowTight: {
    paddingVertical: 10,
  },
  rule: {
    borderTopWidth: 2,
    borderTopColor: colors.surfaceMuted,
  },
  name: {
    flex: 1,
  },
  exercise: {
    fontFamily: fonts.bodyExtraBold,
    fontSize: 15.5,
    lineHeight: 20,
    color: colors.text,
  },
  day: {
    fontFamily: fonts.bodySemiBold,
    fontSize: 13,
    lineHeight: 17,
    color: colors.textMuted,
  },
  value: {
    fontFamily: fonts.bodyBold,
    fontSize: 14.5,
    color: colors.textMuted,
    fontVariant: ['tabular-nums'],
  },
  valueStrong: {
    color: colors.text,
  },
});
