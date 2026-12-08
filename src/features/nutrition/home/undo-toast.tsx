import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors, fonts } from '@/constants/theme';

import { useFoodLog } from '../log/store';
import { TEXT_GROWTH } from '../styles';

/** "Chicken rice bowl deleted · Undo", for a few seconds after a delete. */
export function UndoToast() {
  const log = useFoodLog();
  if (!log.lastDeleted) return null;
  return <Toast text={`${log.lastDeleted.name} deleted`} onUndo={() => log.undo()} />;
}

/** A dark bar at the bottom saying what just happened, with Undo. */
export function Toast({ text, onUndo }: { text: string; onUndo: () => void }) {
  return (
    <View accessibilityRole="alert" style={styles.toast}>
      <Text maxFontSizeMultiplier={TEXT_GROWTH} style={styles.text} numberOfLines={1}>
        {text}
      </Text>
      <Pressable accessibilityRole="button" onPress={onUndo} hitSlop={8} style={styles.undo}>
        <Text maxFontSizeMultiplier={TEXT_GROWTH} style={styles.undoText}>Undo</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  toast: {
    position: 'absolute',
    left: 16,
    right: 16,
    bottom: 16,
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingLeft: 18,
    paddingRight: 8,
    borderRadius: 18,
    backgroundColor: colors.text,
  },
  text: {
    flex: 1,
    fontFamily: fonts.bodySemiBold,
    fontSize: 15,
    color: colors.onPrimary,
  },
  undo: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  undoText: {
    fontFamily: fonts.bodyExtraBold,
    fontSize: 15,
    color: '#A9C1FF',
  },
});
