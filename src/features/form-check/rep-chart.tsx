import { StyleSheet, Text, View } from 'react-native';

import { colors, fonts, MAX_TEXT_GROWTH } from '@/constants/theme';

import { formCheckColors } from './palette';
import type { RepRecord } from './store';

const { adjust, tempoLight } = formCheckColors;
const MAX_COLUMNS = 20;
const BAR_HEIGHT = 46;

/**
 * Rep by rep: one column per rep of the goal. A bar's height is how far the rep went, amber
 * when a cue came up; reps short of the goal are dashed outlines. Reps past the ones recorded
 * (a corrected count) are plain full bars.
 */
export function RepChart({ records, reps, goal, hadCue }: {
  records: RepRecord[];
  reps: number;
  goal: number;
  hadCue: (record: RepRecord) => boolean;
}) {
  const columns = Math.min(MAX_COLUMNS, Math.max(goal, reps));
  const done = Math.min(reps, columns);
  const cued = records.slice(0, done).flatMap((r, i) => (hadCue(r) ? [i + 1] : []));
  const label = `Rep by rep: ${done} of ${goal} reps done.${cued.length ? ` Reps ${cued.join(', ')} had a cue.` : ''}`;
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={label} style={styles.chart}>
      <View style={styles.grid}>
        <View style={styles.top} />
        {Array.from({ length: columns }, (_, i) => {
          const n = i + 1;
          const record = records[i];
          const short = i >= done;
          const cue = !short && record !== undefined && hadCue(record);
          const height = short || !record ? 1 : Math.min(1, Math.max(0.08, record.range));
          return (
            <View key={n} style={styles.column}>
              <View style={styles.well}>
                {short ? (
                  <View testID={`rep-short-${n}`} style={[styles.bar, styles.dashed]} />
                ) : (
                  <View
                    testID={`rep-${n}`}
                    style={[styles.bar, { height: `${height * 100}%`, backgroundColor: cue ? colors.warning : colors.primary }]}
                  />
                )}
              </View>
              <Text
                maxFontSizeMultiplier={MAX_TEXT_GROWTH}
                numberOfLines={1}
                style={[styles.number, short ? styles.numberShort : cue && styles.numberCue]}>
                {n}
              </Text>
            </View>
          );
        })}
      </View>
      <View style={styles.legend}>
        <Key swatch={<View style={[styles.swatch, { backgroundColor: colors.primary }]} />} label="Good rep" />
        <Key swatch={<View style={[styles.swatch, { backgroundColor: colors.warning }]} />} label="Had a cue" />
        <Key swatch={<View style={styles.line} />} label="Top" />
      </View>
    </View>
  );
}

function Key({ swatch, label }: { swatch: React.ReactNode; label: string }) {
  return (
    <View style={styles.key}>
      {swatch}
      <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.keyText}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  chart: { gap: 6 },
  grid: { flexDirection: 'row', gap: 4 },
  top: { position: 'absolute', left: 0, right: 0, top: 0, borderTopWidth: 2, borderStyle: 'dashed', borderColor: tempoLight },
  column: { flex: 1, minWidth: 0, alignItems: 'center', gap: 4 },
  well: { height: BAR_HEIGHT, width: '100%', justifyContent: 'flex-end' },
  bar: { width: '100%', borderTopLeftRadius: 5, borderTopRightRadius: 5, borderBottomLeftRadius: 3, borderBottomRightRadius: 3 },
  dashed: { height: '100%', borderWidth: 2, borderStyle: 'dashed', borderColor: colors.border },
  number: { fontFamily: fonts.bodyExtraBold, fontSize: 14, lineHeight: 16, color: colors.textSoft },
  numberCue: { color: adjust.ink },
  numberShort: { fontFamily: fonts.bodyBold, color: colors.textMuted },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: 14 },
  key: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  swatch: { width: 10, height: 10, borderRadius: 3 },
  line: { width: 14, borderTopWidth: 2, borderStyle: 'dashed', borderColor: tempoLight },
  keyText: { fontFamily: fonts.bodyBold, fontSize: 13, lineHeight: 16, color: colors.textSoft },
});
