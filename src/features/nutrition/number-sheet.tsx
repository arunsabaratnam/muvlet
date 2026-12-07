import { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';

import { Button } from '@/components/ui/button';
import { Sheet } from '@/components/ui/sheet';
import { colors, fonts } from '@/constants/theme';

import { parseNumber } from './add/parse';
import { TEXT_GROWTH } from './styles';

type NumberSheetProps = {
  visible: boolean;
  title: string;
  /** What the field is called for VoiceOver, e.g. "Servings". */
  label: string;
  unit: string;
  value: number;
  min: number;
  max: number;
  /** Rounds what's typed to a whole number. */
  whole?: boolean;
  onDone: (value: number) => void;
  onClose: () => void;
};

/** A sheet for typing one number, with Done off until one between `min` and `max` is typed. */
export function NumberSheet({ visible, title, onClose, ...form }: NumberSheetProps) {
  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      header={
        <Text maxFontSizeMultiplier={TEXT_GROWTH} style={styles.title}>
          {title}
        </Text>
      }>
      {visible ? <NumberForm {...form} /> : null}
    </Sheet>
  );
}

function NumberForm({
  label,
  unit,
  value: start,
  min,
  max,
  whole,
  onDone,
}: Omit<NumberSheetProps, 'visible' | 'title' | 'onClose'>) {
  // Starts empty with the current number shown faintly, so typing replaces it rather than adding
  // to it (iOS doesn't reliably select a field's text when a sheet opens).
  const [text, setText] = useState('');
  const typed = parseNumber(text);
  const value = typed !== null && whole ? Math.round(typed) : typed;
  const valid = value !== null && value >= min && value <= max;
  return (
    <View style={styles.body}>
      <View style={styles.box}>
        <TextInput
          maxFontSizeMultiplier={TEXT_GROWTH}
          accessibilityLabel={label}
          value={text}
          placeholder={String(start)}
          placeholderTextColor={colors.textMuted}
          onChangeText={setText}
          keyboardType={whole ? 'number-pad' : 'decimal-pad'}
          autoFocus
          style={styles.input}
        />
        <Text maxFontSizeMultiplier={TEXT_GROWTH} style={styles.unit}>
          {unit}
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
