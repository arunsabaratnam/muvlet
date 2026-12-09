import { router } from 'expo-router';
import { StyleSheet, Text } from 'react-native';

import { coachColors, colors, fonts } from '@/constants/theme';

/**
 * The agreement under every way of making an account (Save your plan, the sign-up form): muvlet's
 * Terms of Use and Privacy Policy, both on the phone (sign-in-required design).
 */
export function AgreeFinePrint() {
  return (
    <Text style={styles.fine}>
      By continuing you agree to the{' '}
      <Text accessibilityRole="link" onPress={() => router.push('/terms')} style={styles.link}>
        Terms of Use
      </Text>{' '}
      and Muvlet&apos;s{' '}
      <Text accessibilityRole="link" onPress={() => router.push('/privacy')} style={styles.link}>
        Privacy Policy
      </Text>
      .
    </Text>
  );
}

const styles = StyleSheet.create({
  fine: {
    textAlign: 'center',
    fontFamily: fonts.body,
    fontSize: 12.5,
    color: colors.textMuted,
  },
  link: {
    fontFamily: fonts.bodyExtraBold,
    color: coachColors.rex.ink,
  },
});
