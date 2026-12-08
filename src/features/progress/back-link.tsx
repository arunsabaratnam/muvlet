import { router, type Href } from 'expo-router';
import { Pressable, StyleSheet, Text } from 'react-native';

import { colors, fonts } from '@/constants/theme';
import { BackIcon } from '@/features/onboarding/icons';

type BackLinkProps = {
  label: string;
  /** Where to go when there's nothing to go back to. */
  fallback?: Href;
};

/** "‹ Progress" at the top of a page opened from Progress, or a page elsewhere. */
export function BackLink({ label, fallback = '/progress' }: BackLinkProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Back to ${label}`}
      // Opened straight from a link there's nothing behind, so go to the fallback instead.
      onPress={() => (router.canGoBack() ? router.back() : router.replace(fallback))}
      hitSlop={8}
      style={({ pressed }) => [styles.link, pressed && styles.pressed]}>
      <BackIcon color={colors.primaryPressed} size={22} />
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
    color: colors.primaryPressed,
  },
});
