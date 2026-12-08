import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors, fonts } from '@/constants/theme';

import { food, TEXT_GROWTH } from '../styles';

/** For people Food knows no height, weight or age for: the way to daily targets. */
export function AddDetailsCard() {
  return (
    <View style={[food.card, styles.card]}>
      <View style={styles.text}>
        <Text maxFontSizeMultiplier={TEXT_GROWTH} style={styles.title}>
          Want daily targets?
        </Text>
        <Text maxFontSizeMultiplier={TEXT_GROWTH} style={food.muted}>
          Add your height, weight and age.
        </Text>
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Add your details"
        onPress={() => router.push('/food/details')}
        style={({ pressed }) => [styles.add, pressed && styles.pressed]}>
        <Text maxFontSizeMultiplier={TEXT_GROWTH} style={styles.addText}>
          Add
        </Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingVertical: 16,
    paddingLeft: 20,
    paddingRight: 16,
  },
  text: {
    flexShrink: 1,
    gap: 3,
  },
  title: {
    fontFamily: fonts.bodyBold,
    fontSize: 16,
    color: colors.text,
  },
  add: {
    minHeight: 46,
    justifyContent: 'center',
    paddingHorizontal: 16,
    borderRadius: 15,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderBottomWidth: 4,
    borderBottomColor: colors.disabledEdge,
  },
  pressed: {
    backgroundColor: colors.surfaceMuted,
  },
  addText: {
    fontFamily: fonts.bodyBold,
    fontSize: 15,
    color: colors.text,
  },
});
