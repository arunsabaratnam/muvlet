import { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';

import { Button } from '@/components/ui/button';
import { Sheet } from '@/components/ui/sheet';
import { colors, fonts } from '@/constants/theme';

import { parseNumber } from '../add/parse';
import { TEXT_GROWTH } from '../styles';

/** Servings people can log: at least a quarter, at most 20. */
const FEWEST = 0.25;
const MOST = 20;

type ServingsSheetProps = {
  visible: boolean;
  servings: number;
  onDone: (servings: number) => void;
  onClose: () => void;
};

/** "Other amount" for a saved meal: any number of servings from ¼ to 20. */
export function ServingsSheet({ visible, servings, onDone, onClose }: ServingsSheetProps) {
  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      header={
        <Text maxFontSizeMultiplier={TEXT_GROWTH} style={styles.title}>
          How many servings?
        </Text>
      }>
      {visible ? <ServingsForm servings={servings} onDone={onDone} /> : null}
    </Sheet>
  );
}

function ServingsForm({ servings, onDone }: { servings: number; onDone: (servings: number) => void }) {
  const [text, setText] = useState(String(servings));
  const value = parseNumber(text);
  const valid = value !== null && value >= FEWEST && value <= MOST;
  return (
    <View style={styles.body}>
      <View style={styles.box}>
        <TextInput
          maxFontSizeMultiplier={TEXT_GROWTH}
          accessibilityLabel="Servings"
          value={text}
          onChangeText={setText}
          keyboardType="decimal-pad"
          autoFocus
          selectTextOnFocus
          style={styles.input}
        />
        <Text maxFontSizeMultiplier={TEXT_GROWTH} style={styles.unit}>
          servings
        </Text>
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
