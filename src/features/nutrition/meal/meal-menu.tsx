import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { Button } from '@/components/ui/button';
import { Sheet } from '@/components/ui/sheet';
import { colors, fonts } from '@/constants/theme';

import { TEXT_GROWTH } from '../styles';

/** The "…" that opens a logged meal's menu, the same size as Back across from it. */
export function MoreButton({ onPress }: { onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="More"
      onPress={onPress}
      style={({ pressed }) => [styles.more, pressed && styles.pressed]}>
      <Svg width={22} height={22} viewBox="0 0 24 24">
        {[5, 12, 19].map((x) => (
          <Circle key={x} cx={x} cy={12} r={1.9} fill={colors.text} />
        ))}
      </Svg>
    </Pressable>
  );
}

type MealMenuProps = {
  visible: boolean;
  name: string;
  /** Whether "Save to my meals" shows, and whether it's done; null for a saved meal's serving. */
  saveToMeals: 'save' | 'saved' | null;
  busy: boolean;
  onSaveToMeals: () => void;
  onDelete: () => void;
  onClose: () => void;
};

/** What's done to a logged meal as a whole: keep it in Your meals, or delete it. */
export function MealMenu({ visible, name, saveToMeals, busy, onSaveToMeals, onDelete, onClose }: MealMenuProps) {
  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      header={
        <Text maxFontSizeMultiplier={TEXT_GROWTH} accessibilityRole="header" style={styles.title} numberOfLines={2}>
          {name}
        </Text>
      }>
      <View style={styles.actions}>
        {saveToMeals ? (
          <Button
            title={saveToMeals === 'saved' ? 'Saved to my meals' : 'Save to my meals'}
            variant="secondary"
            disabled={saveToMeals === 'saved' || busy}
            onPress={onSaveToMeals}
          />
        ) : null}
        {/* Apart from the rest, and plainly destructive; Food offers Undo after. */}
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ disabled: busy }}
          disabled={busy}
          onPress={onDelete}
          style={({ pressed }) => [styles.delete, pressed && styles.pressed]}>
          <Text maxFontSizeMultiplier={TEXT_GROWTH} style={styles.deleteText}>
            Delete meal
          </Text>
        </Pressable>
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  more: {
    width: 46,
    height: 46,
    borderRadius: 15,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {
    backgroundColor: colors.surfaceMuted,
  },
  title: {
    fontFamily: fonts.headingHeavy,
    fontSize: 22,
    color: colors.text,
  },
  actions: {
    gap: 20,
    paddingBottom: 8,
  },
  delete: {
    alignSelf: 'center',
    minHeight: 48,
    justifyContent: 'center',
    paddingHorizontal: 20,
    borderRadius: 14,
  },
  deleteText: {
    fontFamily: fonts.bodyExtraBold,
    fontSize: 17,
    color: '#C42B30',
  },
});
