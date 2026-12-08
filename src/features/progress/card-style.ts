import { StyleSheet } from 'react-native';

import { colors, fonts } from '@/constants/theme';

/** A Progress page: the scroll area and its big title. */
export const page = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    gap: 18,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 40,
  },
  title: {
    marginHorizontal: 4,
    fontFamily: fonts.headingHeavy,
    fontSize: 32,
    lineHeight: 38,
    letterSpacing: -0.5,
    color: colors.text,
  },
  /** One line in place of a list that has nothing in it yet. */
  empty: {
    fontFamily: fonts.bodySemiBold,
    fontSize: 14.5,
    lineHeight: 20,
    color: colors.textMuted,
  },
});

/** The Progress cards: a 2px border with a 6px ledge underneath, like the level card on Today. */
export const card = StyleSheet.create({
  panel: {
    gap: 14,
    padding: 16,
    borderRadius: 20,
    borderWidth: 2,
    borderBottomWidth: 6,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  heading: {
    fontFamily: fonts.bodyExtraBold,
    fontSize: 19,
    color: colors.text,
  },
  muted: {
    fontFamily: fonts.bodyBold,
    fontSize: 14,
    color: colors.textMuted,
    fontVariant: ['tabular-nums'],
  },
});
