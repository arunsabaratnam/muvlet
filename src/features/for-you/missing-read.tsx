import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { colors } from '@/constants/theme';
import { BackLink } from '@/features/progress/back-link';
import { page } from '@/features/progress/card-style';

/** In place of a page whose link names a read or coach that doesn't exist. */
export function MissingRead({ text = "That read isn't here." }: { text?: string }) {
  return (
    <SafeAreaView edges={['top']} style={page.screen}>
      <View style={styles.content}>
        <BackLink label="For you" fallback="/today/for-you" />
        <Text style={[page.empty, styles.line]}>{text}</Text>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  content: {
    gap: 12,
    paddingHorizontal: 16,
    paddingTop: 12,
  },
  // Readable on the grey page background.
  line: {
    color: colors.textSoft,
  },
});
