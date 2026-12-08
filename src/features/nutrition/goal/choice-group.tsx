import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors, fonts } from '@/constants/theme';

import { TEXT_GROWTH } from '../styles';

type ChoiceGroupProps<T extends string> = {
  /** What the group is, for VoiceOver. */
  label: string;
  options: readonly T[];
  value: T | null;
  onChange: (value: T) => void;
};

/** A row of choices on a grey track, the picked one on white (Show first, Male / Female). */
export function ChoiceGroup<T extends string>({ label, options, value, onChange }: ChoiceGroupProps<T>) {
  return (
    <View accessibilityLabel={label} style={styles.track}>
      {options.map((option) => {
        const picked = option === value;
        return (
          <Pressable
            key={option}
            accessibilityRole="button"
            accessibilityState={{ selected: picked }}
            onPress={() => onChange(option)}
            style={[styles.option, picked && styles.picked]}>
            <Text maxFontSizeMultiplier={TEXT_GROWTH} style={[styles.text, picked && styles.pickedText]}>
              {option}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    flexDirection: 'row',
    padding: 4,
    borderRadius: 16,
    backgroundColor: '#E4E9F1',
  },
  option: {
    flex: 1,
    minHeight: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  picked: {
    backgroundColor: colors.surface,
  },
  text: {
    fontFamily: fonts.bodyBold,
    fontSize: 15,
    color: colors.text,
  },
  pickedText: {
    fontFamily: fonts.bodyExtraBold,
  },
});
