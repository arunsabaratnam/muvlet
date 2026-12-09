import { StyleSheet, Text, View, type DimensionValue } from 'react-native';

import { colors, fonts, MAX_TEXT_GROWTH } from '@/constants/theme';

import { formCheckColors } from './palette';

const { tracking, onDarkGlass, onDarkHint, onDarkDone } = formCheckColors;
/** The green band: the top of the movement for reps, the level middle for a hold. */
const TOP_BAND = 0.14;
const MIDDLE_BAND: [number, number] = [0.4, 0.6];
const MARKER = 24;
const TRACK = 14;

const clamp01 = (value: number) => (Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : 0);
const fromTop = (value: number): DimensionValue => `${(1 - value) * 100}%`;

/**
 * How far through the movement you are, beside the live outline: white fill up to `value`
 * (0 bottom, 1 top), the green target band, and ticks where the last three reps peaked. With a
 * middle target (a plank's hips) a marker shows where you are instead of a fill. `limit` draws
 * a dashed line at that height and turns the fill amber at or past it.
 */
export type RangeBarProps = {
  value: number;
  peaks: number[];
  /** Top then bottom. */
  labels: [string, string];
  target: 'top' | 'middle';
  limit?: number;
  /** False on a short stage: the labels need about 60 pt at the largest text size. */
  labelled?: boolean;
};

export function RangeBar({ value, peaks, labels, target, limit, labelled = true }: RangeBarProps) {
  const v = clamp01(value);
  const level = v >= MIDDLE_BAND[0] && v <= MIDDLE_BAND[1];
  const over = limit !== undefined && v >= limit;
  const said = target === 'top'
    ? `Range of motion, ${Math.round(v * 100)} percent`
    : `Range: ${level ? 'level' : (v > MIDDLE_BAND[1] ? labels[0] : labels[1]).toLowerCase()}`;
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={said} style={styles.bar}>
      {labelled ? <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.label}>{labels[0]}</Text> : null}
      <View style={styles.track}>
        <View
          style={[
            styles.band,
            target === 'top'
              ? { top: 0, height: `${TOP_BAND * 100}%` }
              : { top: fromTop(MIDDLE_BAND[1]), height: `${(MIDDLE_BAND[1] - MIDDLE_BAND[0]) * 100}%` },
          ]}
        />
        {target === 'top' ? (
          <View testID="range-fill" style={[styles.fill, { height: `${v * 100}%`, backgroundColor: over ? colors.warning : colors.surface }]} />
        ) : (
          <View testID="range-marker" style={[styles.marker, { top: fromTop(v), borderColor: level ? tracking : colors.warning }]} />
        )}
        {peaks.slice(-3).map((peak, i) => (
          <View key={i} testID="range-peak" style={[styles.peak, { top: fromTop(clamp01(peak)) }]} />
        ))}
        {limit !== undefined ? <View style={[styles.limit, { top: fromTop(clamp01(limit)) }]} /> : null}
      </View>
      {labelled ? <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.label}>{labels[1]}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { width: 56, alignItems: 'center', gap: 6 },
  label: { fontFamily: fonts.bodyExtraBold, fontSize: 14, lineHeight: 18, color: onDarkHint },
  track: { flex: 1, width: TRACK, borderRadius: TRACK / 2, backgroundColor: onDarkGlass },
  band: { position: 'absolute', left: -4, right: -4, borderRadius: 9, borderWidth: 2, borderColor: tracking },
  fill: { position: 'absolute', left: 0, right: 0, bottom: 0, borderRadius: TRACK / 2 },
  marker: {
    position: 'absolute', left: (TRACK - MARKER) / 2, width: MARKER, height: MARKER, marginTop: -MARKER / 2,
    borderRadius: MARKER / 2, borderWidth: 4, backgroundColor: colors.surface,
  },
  peak: { position: 'absolute', left: -10, width: 8, height: 3, marginTop: -1.5, borderRadius: 2, backgroundColor: onDarkDone },
  limit: { position: 'absolute', left: -8, right: -8, borderTopWidth: 3, borderStyle: 'dashed', borderColor: colors.warning },
});
