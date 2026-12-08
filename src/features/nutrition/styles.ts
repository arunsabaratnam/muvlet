import { StyleSheet } from 'react-native';

import { colors, fonts, MAX_TEXT_GROWTH } from '@/constants/theme';

/** Food's colours for each nutrient, as on the canvas: protein matches Today's protein ring. */
/** How far text may grow with the phone's text size, so big figures still fit. */
export const TEXT_GROWTH = MAX_TEXT_GROWTH;

/** The drawn plate behind foods: its warm backdrop, rim and the food on it. */
export const plateColors = { backdrop: '#F4EFE6', rim: '#E3DACB', plate: '#FFFFFF', food: '#EEE7DA' };

export const nutrientColors = {
  calories: colors.primary,
  protein: '#FF9254',
  carbs: '#16A383',
  fat: '#7A5CE6',
} as const;

/** A Food page: the scroll area, its big title, section headings and white cards. */
export const food = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    gap: 20,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 48,
  },
  title: {
    fontFamily: fonts.headingHeavy,
    fontSize: 34,
    lineHeight: 40,
    letterSpacing: -0.5,
    color: colors.text,
  },
  heading: {
    fontFamily: fonts.heading,
    fontSize: 22,
    lineHeight: 28,
    color: colors.text,
  },
  card: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 22,
  },
  muted: {
    fontFamily: fonts.body,
    fontSize: 14,
    lineHeight: 19,
    color: colors.textMuted,
  },
});
