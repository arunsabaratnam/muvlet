import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { colors, fonts } from '@/constants/theme';

import { plateColors, TEXT_GROWTH } from '../styles';

/** The largest drawn plate's radius; smaller amounts shrink so their area matches the amount. */
const MAX_RADIUS = 46;

/** One amount to choose: its words, how much it is (sets the plate's size), and a line under it. */
export type Tile = { label: string; size: number; detail: string; accessibilityLabel: string };

type PortionTilesProps = {
  tiles: Tile[];
  /** Index of the chosen tile, or -1 when another amount is chosen. */
  selected: number;
  onSelect: (index: number) => void;
};

/** Amount choices drawn as plates sized by how much food each is, so "½" looks like half. */
export function PortionTiles({ tiles, selected, onSelect }: PortionTilesProps) {
  const most = Math.max(...tiles.map((tile) => tile.size));
  return (
    <View style={styles.row}>
      {tiles.map((tile, i) => {
        const r = MAX_RADIUS * Math.sqrt(tile.size / most);
        const chosen = i === selected;
        return (
          <Pressable
            key={tile.label}
            accessibilityRole="button"
            accessibilityLabel={tile.accessibilityLabel}
            accessibilityState={{ selected: chosen }}
            onPress={() => onSelect(i)}
            style={[styles.tile, chosen && styles.chosen]}>
            <Svg width={56} height={56} viewBox="0 0 100 100">
              <Circle cx={50} cy={50} r={r} fill={plateColors.plate} stroke={plateColors.rim} strokeWidth={2.5} />
              <Circle cx={50} cy={50} r={r * 0.75} fill={plateColors.food} />
            </Svg>
            <Text maxFontSizeMultiplier={TEXT_GROWTH} style={styles.label}>
              {tile.label}
            </Text>
            <Text maxFontSizeMultiplier={TEXT_GROWTH} style={styles.grams}>
              {tile.detail}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    gap: 10,
  },
  tile: {
    flex: 1,
    minHeight: 44,
    alignItems: 'center',
    gap: 6,
    paddingVertical: 12,
    paddingHorizontal: 6,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  chosen: {
    borderWidth: 2,
    borderColor: colors.primary,
    backgroundColor: '#F2F6FF',
  },
  label: {
    textAlign: 'center',
    fontFamily: fonts.bodyBold,
    fontSize: 16,
    color: colors.text,
  },
  grams: {
    fontFamily: fonts.body,
    fontSize: 13,
    color: colors.textMuted,
  },
});
