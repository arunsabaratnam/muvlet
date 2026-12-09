import { StyleSheet, Text, View } from 'react-native';

import { colors, fonts } from '@/constants/theme';

import { AuthFrame, authText } from './auth-frame';
import { PRIVACY_POLICY, PRIVACY_UPDATED } from './privacy-policy';

/** The privacy policy, marked as a draft until the team signs off the final text (spec §13). */
export function PrivacyScreen() {
  return (
    <AuthFrame title="Privacy Policy">
      <Text style={styles.draft}>Draft · updated {PRIVACY_UPDATED} · for review</Text>
      {PRIVACY_POLICY.map((section) => (
        <View key={section.heading} style={styles.section}>
          <Text accessibilityRole="header" style={styles.heading}>
            {section.heading}
          </Text>
          {section.paragraphs.map((paragraph) => (
            <Text key={paragraph} style={authText.body}>
              {paragraph}
            </Text>
          ))}
        </View>
      ))}
    </AuthFrame>
  );
}

const styles = StyleSheet.create({
  draft: {
    alignSelf: 'flex-start',
    paddingVertical: 4,
    paddingHorizontal: 10,
    borderRadius: 999,
    overflow: 'hidden',
    backgroundColor: colors.surfaceMuted,
    fontFamily: fonts.bodyExtraBold,
    fontSize: 12.5,
    color: colors.textMuted,
  },
  section: {
    gap: 8,
  },
  heading: {
    marginTop: 6,
    fontFamily: fonts.bodyExtraBold,
    fontSize: 18,
    color: colors.text,
  },
});
