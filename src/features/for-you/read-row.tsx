import { StyleSheet, Text, View } from 'react-native';

import { colors, fonts } from '@/constants/theme';
import { CoachFace } from '@/features/today/coach-face';
import { Press } from '@/features/today/press';

import type { Read } from './reads';

type ReadRowProps = {
  read: Read;
  /** Under the title, e.g. "2 min read". */
  sub: string;
  onPress: () => void;
};

/** A read as a plain row: the coach's face, the title and one quiet line. */
export function ReadRow({ read, sub, onPress }: ReadRowProps) {
  return (
    <Press
      accessibilityRole="link"
      accessibilityLabel={read.title}
      onPress={onPress}
      style={styles.row}>
      <CoachFace coach={read.coach} size={48} zoom={1.1} />
      <View style={styles.text}>
        <Text style={styles.title}>{read.title}</Text>
        <Text style={styles.sub}>{sub}</Text>
      </View>
    </Press>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: 64,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 8,
    paddingHorizontal: 4,
  },
  text: {
    flex: 1,
    gap: 2,
  },
  title: {
    fontFamily: fonts.bodyExtraBold,
    fontSize: 16.5,
    lineHeight: 21,
    color: colors.text,
  },
  sub: {
    fontFamily: fonts.bodySemiBold,
    fontSize: 14,
    color: colors.textSoft,
  },
});
