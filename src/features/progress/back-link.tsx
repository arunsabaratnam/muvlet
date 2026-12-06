import { router } from 'expo-router';
import { Pressable, StyleSheet, Text } from 'react-native';

import { colors, fonts } from '@/constants/theme';
import { BackIcon } from '@/features/onboarding/icons';

/** "‹ Progress" at the top of a page opened from Progress. */
export function BackLink({ label }: { label: string }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Back to ${label}`}
      // Opened straight from a link there's nothing behind, so go to Progress instead.
      onPress={() => (router.canGoBack() ? router.back() : router.replace('/progress'))}
      hitSlop={8}
      style={({ pressed }) => [styles.link, pressed && styles.pressed]}>
      <BackIcon color={colors.primary} size={22} />
      <Text style={styles.label}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  link: {
    alignSelf: 'flex-start',
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    paddingRight: 8,
  },
  pressed: {
    opacity: 0.6,
  },
  label: {
    fontFamily: fonts.bodyExtraBold,
    fontSize: 16,
    color: colors.primary,
  },
});
