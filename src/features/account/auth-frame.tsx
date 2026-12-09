import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { coachColors, colors, fonts } from '@/constants/theme';
import { BackIcon } from '@/features/onboarding/icons';

/**
 * The account screens' shared frame: Back, a heading, and a body that scrolls clear of the
 * keyboard. `back={false}` for a screen with nowhere to go back to (consent, behind the gate).
 */
export function AuthFrame({ title, back = true, children }: { title: string; back?: boolean; children: ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={[styles.content, { paddingTop: insets.top + 6, paddingBottom: insets.bottom + 28 }]}
      keyboardShouldPersistTaps="handled"
      automaticallyAdjustKeyboardInsets>
      {back ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Back"
          hitSlop={12}
          onPress={() => router.back()}
          style={styles.back}>
          <BackIcon color={colors.textMuted} size={26} />
        </Pressable>
      ) : null}
      <Text accessibilityRole="header" style={styles.title}>
        {title}
      </Text>
      {children}
    </ScrollView>
  );
}

/** Text styles the account screens share. */
export const authText = StyleSheet.create({
  body: {
    fontFamily: fonts.bodySemiBold,
    fontSize: 15.5,
    color: colors.textMuted,
  },
  error: {
    textAlign: 'center',
    fontFamily: fonts.bodyBold,
    fontSize: 13.5,
    color: colors.danger,
  },
  link: {
    alignSelf: 'center',
    paddingVertical: 10,
    fontFamily: fonts.bodyExtraBold,
    fontSize: 15,
    color: coachColors.rex.ink,
  },
});

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    flexGrow: 1,
    gap: 14,
    paddingHorizontal: 22,
  },
  back: {
    alignSelf: 'flex-start',
    marginLeft: -6,
    paddingVertical: 11,
  },
  title: {
    fontFamily: fonts.headingHeavy,
    fontSize: 30,
    letterSpacing: -0.6,
    color: colors.text,
  },
});
