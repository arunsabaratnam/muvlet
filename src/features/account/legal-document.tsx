import { StyleSheet, Text, View } from 'react-native';

import { colors, fonts } from '@/constants/theme';

import { AuthFrame, authText } from './auth-frame';

export type LegalSection = { heading: string; paragraphs: string[] };

/** A legal text (the privacy policy, the terms), marked as a draft until it's signed off. */
export function LegalDocument({ title, updated, sections }: { title: string; updated: string; sections: LegalSection[] }) {
  return (
    <AuthFrame title={title}>
      <Text style={styles.draft}>Draft · updated {updated} · for review</Text>
      {sections.map((section) => (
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
