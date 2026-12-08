import { useState, type Ref } from 'react';
import { StyleSheet, Text, TextInput, View, type StyleProp, type ViewStyle } from 'react-native';

import { colors, fonts } from '@/constants/theme';
import { TEXT_GROWTH } from '../styles';

type FieldProps = {
  label: string;
  value: string;
  onChangeText: (text: string) => void;
  unit?: string;
  /** Numbers get the number pad and a bigger figure. */
  numeric?: boolean;
  big?: boolean;
  placeholder?: string;
  /** Ready to type into when the screen opens. */
  autoFocus?: boolean;
  ref?: Ref<TextInput>;
  style?: StyleProp<ViewStyle>;
};

/**
 * A labelled box to type in, as on Quick add: the label above, an optional unit after. It's
 * outlined only while it's being typed in.
 */
export function Field({ label, value, onChangeText, unit, numeric, big, placeholder, autoFocus, ref, style }: FieldProps) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={[styles.box, big && styles.bigBox, focused && styles.focused, style]}>
      <Text maxFontSizeMultiplier={TEXT_GROWTH} style={styles.label}>{label}</Text>
      <View style={styles.row}>
        <TextInput maxFontSizeMultiplier={TEXT_GROWTH}
          ref={ref}
          accessibilityLabel={label}
          value={value}
          onChangeText={onChangeText}
          autoFocus={autoFocus}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          keyboardType={numeric ? 'decimal-pad' : 'default'}
          placeholder={placeholder}
          placeholderTextColor={colors.textFaint}
          style={[styles.input, big && styles.bigInput]}
        />
        {unit ? <Text maxFontSizeMultiplier={TEXT_GROWTH} style={styles.unit}>{unit}</Text> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 16,
    paddingVertical: 10,
    paddingHorizontal: 14,
    gap: 2,
  },
  bigBox: {
    borderWidth: 2,
    borderRadius: 22,
    paddingVertical: 16,
    paddingHorizontal: 20,
  },
  focused: {
    borderColor: colors.primary,
  },
  label: {
    fontFamily: fonts.bodySemiBold,
    fontSize: 13,
    color: colors.textMuted,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 6,
  },
  input: {
    flex: 1,
    minHeight: 32,
    padding: 0,
    fontFamily: fonts.bodyBold,
    fontSize: 18,
    color: colors.text,
  },
  bigInput: {
    minHeight: 52,
    fontFamily: fonts.headingHeavy,
    fontSize: 40,
  },
  unit: {
    fontFamily: fonts.bodySemiBold,
    fontSize: 16,
    color: colors.textMuted,
  },
});
