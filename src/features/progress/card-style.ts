import { StyleSheet } from 'react-native';

import { colors, fonts } from '@/constants/theme';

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
