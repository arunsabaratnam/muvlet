import { router } from 'expo-router';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { colors } from '@/constants/theme';
import { BackLink } from '@/features/progress/back-link';
import { page } from '@/features/progress/card-style';

import { readHref } from './links';
import { ReadRow } from './read-row';
import { READS } from './reads';
import { useForYou } from './store';
import { readMeta } from './today-card';

/** Reads saved from the bookmark on a read, newest first. Opened from For you. */
export default function SavedScreen() {
  const { saved, isRead } = useForYou();

  return (
    <SafeAreaView edges={['top']} style={page.screen}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.top}>
          <BackLink label="For you" fallback="/today/for-you" />
          <Text accessibilityRole="header" style={page.title}>
            Saved
          </Text>
        </View>
        {saved.length ? (
          <View style={styles.list}>
            {saved.map((id) => (
              <ReadRow
                key={id}
                read={READS[id]}
                sub={readMeta(id, isRead(id))}
                onPress={() => router.push(readHref(id, 'saved'))}
              />
            ))}
          </View>
        ) : (
          <Text style={[page.empty, styles.empty]}>Reads you save show up here.</Text>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  content: {
    gap: 20,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 40,
  },
  top: {
    gap: 4,
  },
  list: {
    gap: 2,
  },
  // Readable on the grey page background.
  empty: {
    marginHorizontal: 4,
    color: colors.textSoft,
  },
});
