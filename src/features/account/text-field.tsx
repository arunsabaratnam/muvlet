import { useState, type ReactNode, type Ref } from 'react';
import { StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';

import { coachColors, colors, fonts } from '@/constants/theme';

/** A labelled text box for the account screens, outlined while it's being typed in. */
export function TextField({
  label,
  accessory,
  ref,
  ...input
}: TextInputProps & { label: string; accessory?: ReactNode; ref?: Ref<TextInput> }) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <View style={[styles.input, focused && styles.inputFocused]}>
        <TextInput
          ref={ref}
          accessibilityLabel={label}
          placeholderTextColor={colors.textFaint}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          style={styles.inputText}
          {...input}
        />
        {accessory}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  field: {
    gap: 6,
  },
  label: {
    fontFamily: fonts.bodyExtraBold,
    fontSize: 13,
    color: colors.textMuted,
  },
  input: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 16,
    borderWidth: 2,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  inputFocused: {
    borderColor: coachColors.rex.ink,
  },
  inputText: {
    flex: 1,
    padding: 14,
    fontFamily: fonts.bodySemiBold,
    fontSize: 16,
    color: colors.text,
  },
});
