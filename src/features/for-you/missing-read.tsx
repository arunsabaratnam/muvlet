import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { colors } from '@/constants/theme';
import { BackLink } from '@/features/progress/back-link';
import { page } from '@/features/progress/card-style';

/** In place of a read or Ask whose link names a read that doesn't exist. */
export function MissingRead() {
  return (
    <SafeAreaView edges={['top']} style={page.screen}>
      <View style={styles.content}>
        <BackLink label="For you" fallback="/today/for-you" />
        <Text style={[page.empty, styles.line]}>That read isn&apos;t here.</Text>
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
