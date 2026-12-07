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
  style?: StyleProp<ViewStyle>;
};

/** A labelled box to type in, as on Quick add: the label above, an optional unit after. */
export function Field({ label, value, onChangeText, unit, numeric, big, placeholder, style }: FieldProps) {
  return (
    <View style={[styles.box, big && styles.bigBox, style]}>
      <Text maxFontSizeMultiplier={TEXT_GROWTH} style={styles.label}>{label}</Text>
      <View style={styles.row}>
        <TextInput maxFontSizeMultiplier={TEXT_GROWTH}
          accessibilityLabel={label}
          value={value}
          onChangeText={onChangeText}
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
    borderColor: colors.primary,
    borderRadius: 22,
    paddingVertical: 16,
    paddingHorizontal: 20,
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
