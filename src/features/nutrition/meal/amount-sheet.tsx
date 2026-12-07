import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { Button } from '@/components/ui/button';
import { Sheet } from '@/components/ui/sheet';
import { colors, fonts } from '@/constants/theme';

import { parseNumber } from '../add/parse';
import { TEXT_GROWTH } from '../styles';

type AmountSheetProps = {
  visible: boolean;
  name: string;
  /** Null for an item without a weight (a quick add): then it can only be removed. */
  grams: number | null;
  onDone: (grams: number) => void;
  /** When given, the sheet offers "Remove from meal". */
  onRemove?: () => void;
  onClose: () => void;
};

/** Change how many grams of one food were eaten, or take it out of the meal. */
export function AmountSheet({ visible, name, grams, onDone, onRemove, onClose }: AmountSheetProps) {
  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      header={
        <Text maxFontSizeMultiplier={TEXT_GROWTH} style={styles.title}>
          {name}
        </Text>
      }>
      {/* Remounts with each opening, so it starts from the item's current amount. */}
      {visible && grams !== null ? <AmountForm grams={grams} onDone={onDone} /> : null}
      {visible && onRemove ? (
        <Pressable accessibilityRole="button" onPress={onRemove} style={styles.remove}>
          <Text maxFontSizeMultiplier={TEXT_GROWTH} style={styles.removeText}>
            Remove from meal
          </Text>
        </Pressable>
      ) : null}
    </Sheet>
  );
}

function AmountForm({ grams, onDone }: { grams: number; onDone: (grams: number) => void }) {
  const [text, setText] = useState(String(grams));
  const value = parseNumber(text);
  const valid = value !== null && value > 0 && value <= 5000;
  return (
    <View style={styles.body}>
      <View style={styles.box}>
        <TextInput maxFontSizeMultiplier={TEXT_GROWTH}
          accessibilityLabel="Grams"
          value={text}
          onChangeText={setText}
          keyboardType="decimal-pad"
          autoFocus
          selectTextOnFocus
          style={styles.input}
        />
        <Text maxFontSizeMultiplier={TEXT_GROWTH} style={styles.unit}>g</Text>
      </View>
      <Button title="Done" disabled={!valid} onPress={() => valid && onDone(value)} />
    </View>
  );
}

const styles = StyleSheet.create({
  title: {
    fontFamily: fonts.heading,
    fontSize: 22,
    color: colors.text,
  },
  body: {
    gap: 16,
    paddingTop: 8,
  },
  box: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 8,
    paddingVertical: 12,
    paddingHorizontal: 18,
    borderRadius: 18,
    borderWidth: 2,
    borderColor: colors.primary,
  },
  input: {
    flex: 1,
    padding: 0,
    fontFamily: fonts.headingHeavy,
    fontSize: 36,
    color: colors.text,
  },
  remove: {
    alignSelf: 'center',
    minHeight: 48,
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  removeText: {
    fontFamily: fonts.bodyBold,
    fontSize: 16,
    color: colors.textMuted,
  },
  unit: {
    fontFamily: fonts.bodySemiBold,
    fontSize: 18,
    color: colors.textMuted,
  },
});
