import { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';

import { Button } from '@/components/ui/button';
import { Sheet } from '@/components/ui/sheet';
import { colors, fonts } from '@/constants/theme';

import { parseNumber } from '../add/parse';
import { TEXT_GROWTH } from '../styles';

type AmountSheetProps = {
  visible: boolean;
  name: string;
  grams: number;
  onDone: (grams: number) => void;
  onClose: () => void;
};

/** Change how many grams of one food were eaten. */
export function AmountSheet({ visible, name, grams, onDone, onClose }: AmountSheetProps) {
  return (
    <Sheet visible={visible} onClose={onClose} header={<Text maxFontSizeMultiplier={TEXT_GROWTH} style={styles.title}>{name}</Text>}>
      {/* Remounts with each opening, so it starts from the item's current amount. */}
      {visible ? <AmountForm grams={grams} onDone={onDone} /> : null}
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
  unit: {
    fontFamily: fonts.bodySemiBold,
    fontSize: 18,
    color: colors.textMuted,
  },
});
