import { router } from 'expo-router';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { colors, fonts } from '@/constants/theme';
import { BackLink } from '@/features/progress/back-link';
import { page } from '@/features/progress/card-style';
import type { CoachName } from '@/features/welcome/coach';

import { readHref } from './links';
import { ReadRow } from './read-row';
import { COACH_NAMES, READ_IDS, READS, readingMinutes, type Read } from './reads';
import { useSavedReads } from './saved';

const COACHES: CoachName[] = ['rex', 'axel', 'luna', 'sage'];

/** Every read: the saved ones first, then each coach's. Opened from For you. */
export default function AllReadsScreen() {
  const { saved } = useSavedReads();
  const groups = [
    ...(saved.length ? [{ name: 'Saved', reads: saved.map((id) => READS[id]) }] : []),
    ...COACHES.map((coach) => ({
      name: COACH_NAMES[coach],
      reads: READ_IDS.map((id) => READS[id]).filter((read) => read.coach === coach),
    })),
  ];

  return (
    <SafeAreaView edges={['top']} style={page.screen}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.top}>
          <BackLink label="For you" fallback="/today/for-you" />
          <Text accessibilityRole="header" style={page.title}>
            All reads
          </Text>
        </View>
        {groups.map((group) => (
          <View key={group.name} style={styles.group}>
            <Text accessibilityRole="header" style={styles.heading}>
              {group.name}
            </Text>
            {group.reads.map((read: Read) => (
              <ReadRow
                key={read.id}
                read={read}
                sub={`${readingMinutes(read)} min read`}
                onPress={() => router.push(readHref(read.id, 'all-reads'))}
              />
            ))}
          </View>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  content: {
    gap: 24,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 40,
  },
  top: {
    gap: 4,
  },
  group: {
    gap: 2,
  },
  heading: {
    marginHorizontal: 4,
    marginBottom: 6,
    fontFamily: fonts.heading,
    fontSize: 19,
    color: colors.text,
  },
});
