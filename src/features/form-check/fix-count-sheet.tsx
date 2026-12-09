import { useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';

import { Button, Sheet } from '@/components/ui';
import { colors, fonts, MAX_TEXT_GROWTH } from '@/constants/theme';

import { repsLabel } from './format';
import { useFormCheck, type SetResult } from './store';
import { Step } from './ui/stepper';

const MAX_REPS = 99;

/** Lets the person correct the rep count: theirs is the number that's logged. */
export function FixCountSheet({ result, visible, onClose }: { result: SetResult; visible: boolean; onClose: () => void }) {
  // The set as it was when the sheet opened, kept as it slides away so a saved fix doesn't show in it first.
  const [open, setOpen] = useState({ visible, result });
  if (visible !== open.visible) setOpen({ visible, result: visible ? result : open.result });
  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      header={
        <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} accessibilityRole="header" style={styles.title}>
          How many did you do?
        </Text>
      }>
      <Body result={open.result} onClose={onClose} />
    </Sheet>
  );
}

function Body({ result, onClose }: { result: SetResult; onClose: () => void }) {
  const { fixReps } = useFormCheck();
  const [n, setN] = useState(result.reps);
  const [saving, setSaving] = useState(false);
  const nudge = (by: number) => setN(was => Math.min(MAX_REPS, Math.max(0, was + by)));

  const save = async () => {
    if (n === result.reps) return onClose();
    setSaving(true);
    try {
      await fixReps(result.id, n);
      onClose();
    } catch {
      Alert.alert("Couldn't save that", 'Your number stays as it was.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={styles.body}>
      <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.counted}>
        {`I counted ${result.reps}. Your number is the one that's logged.`}
      </Text>
      <View style={styles.stepper}>
        <Step label="One fewer" plus={false} onPress={() => nudge(-1)} large />
        <Text maxFontSizeMultiplier={1} accessibilityLiveRegion="polite" style={styles.number}>{n}</Text>
        <Step label="One more" plus onPress={() => nudge(1)} large />
      </View>
      <View style={styles.buttons}>
        <Button title={`Save ${repsLabel(n)}`} disabled={saving} onPress={save} />
        <Pressable accessibilityRole="button" onPress={onClose} style={styles.keep}>
          <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.keepText}>{`Keep ${result.reps}`}</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  title: { fontFamily: fonts.headingHeavy, fontSize: 26, lineHeight: 32, color: colors.text },
  body: { gap: 16, paddingBottom: 24 },
  counted: { fontFamily: fonts.bodyMedium, fontSize: 15, lineHeight: 21, color: colors.textSoft },
  stepper: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 20 },
  number: {
    minWidth: 72,
    textAlign: 'center',
    fontFamily: fonts.headingHeavy,
    fontSize: 56,
    lineHeight: 60,
    color: colors.primaryPressed,
    fontVariant: ['tabular-nums'],
  },
  buttons: { gap: 4 },
  keep: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  keepText: { fontFamily: fonts.bodyExtraBold, fontSize: 15, color: colors.primaryPressed },
});
