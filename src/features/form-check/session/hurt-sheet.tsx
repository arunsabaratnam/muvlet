import { useEffect, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Button, Sheet } from '@/components/ui';
import { colors, fonts, MAX_TEXT_GROWTH, stopColors } from '@/constants/theme';
import { useNutritionSettings } from '@/features/nutrition/settings-store';
import { DEFAULT_ANSWERS } from '@/features/onboarding/answers';

import type { SessionState } from '../session';
import { yours } from './parts';

/** The body areas onboarding asks to go easy on, in its order. */
const AREAS = ['Knees', 'Lower back', 'Shoulders', 'Wrists', 'Neck', 'Hips', 'Elbows', 'Ankles'];
/** The set ends once the sheet has slid away. */
const AFTER_SHEET_MS = 260;

/**
 * Something hurts: the set ends however the sheet closes. Picking an area can add it to the
 * areas to go easy on, the same list onboarding asks about.
 */
export function HurtSheet({ visible, state, onEnd }: { visible: boolean; state: SessionState; onEnd: (area: string) => void }) {
  const [area, setArea] = useState<string>();
  const [ending, setEnding] = useState<string>();
  useEffect(() => {
    if (ending === undefined) return;
    const timer = setTimeout(() => onEnd(ending), AFTER_SHEET_MS);
    return () => clearTimeout(timer);
  }, [ending, onEnd]);
  return (
    <Sheet
      visible={visible && ending === undefined}
      onClose={() => setEnding(area ?? 'unspecified')}
      header={
        <View style={styles.header}>
          <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} accessibilityRole="header" style={styles.title}>Stop here. What hurts?</Text>
          <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.sub}>{`This set has ended. ${yours(state, 'kept')}.`}</Text>
        </View>
      }>
      {/* Kept while the sheet slides away, so it doesn't empty first. */}
      {visible ? <HurtBody area={area} onPick={setArea} onEnd={setEnding} /> : null}
    </Sheet>
  );
}

function HurtBody({ area, onPick, onEnd }: { area?: string; onPick: (area: string) => void; onEnd: (area: string) => void }) {
  const { answers, saveAnswers } = useNutritionSettings();
  const [saving, setSaving] = useState(false);

  async function goEasy() {
    if (!area || saving) return;
    setSaving(true);
    const base = answers ?? DEFAULT_ANSWERS;
    if (!base.limits.includes(area)) {
      try {
        // Any area replaces "Nothing", as it does in onboarding.
        await saveAnswers({ ...base, limits: [...base.limits.filter(limit => limit !== 'Nothing'), area] });
      } catch {
        Alert.alert("Couldn't save that");
      }
    }
    onEnd(area);
  }

  return (
    <ScrollView contentContainerStyle={styles.body}>
      <View accessibilityRole="radiogroup" accessibilityLabel="Where it hurts" style={styles.grid}>
        {AREAS.map(name => {
          const on = name === area;
          return (
            <Pressable
              key={name}
              accessibilityRole="radio"
              accessibilityState={{ checked: on, disabled: saving }}
              disabled={saving}
              onPress={() => onPick(name)}
              style={[styles.area, on && styles.areaOn]}>
              <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={[styles.areaText, on && styles.areaTextOn]}>{name}</Text>
            </Pressable>
          );
        })}
      </View>
      <View style={styles.help}>
        <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.helpTitle}>When to get help</Text>
        <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.helpText}>
          {"Sharp pain, or pain that doesn't ease with rest, means stop for today. If it keeps coming back, see a doctor or physio."}
        </Text>
      </View>
      <View style={styles.buttons}>
        <Button
          title={area ? `Go easy on ${area.toLowerCase()} from now on` : 'Go easy on it from now on'}
          disabled={!area || saving}
          onPress={goEasy}
        />
        <Button title="Done" variant="secondary" disabled={saving} onPress={() => onEnd(area ?? 'unspecified')} />
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  header: { gap: 4 },
  title: { fontFamily: fonts.headingHeavy, fontSize: 26, lineHeight: 32, color: colors.text },
  sub: { fontFamily: fonts.bodyMedium, fontSize: 15, lineHeight: 21, color: colors.textSoft },
  body: { gap: 14 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  area: {
    flexBasis: '22%', flexGrow: 1, minHeight: 44, paddingHorizontal: 4, alignItems: 'center', justifyContent: 'center',
    borderRadius: 12, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface,
  },
  areaOn: { borderWidth: 2, borderColor: stopColors.ink, backgroundColor: stopColors.wash },
  areaText: { textAlign: 'center', fontFamily: fonts.bodyBold, fontSize: 14, lineHeight: 18, color: colors.text },
  areaTextOn: { fontFamily: fonts.bodyExtraBold, color: stopColors.ink },
  help: { gap: 4, paddingVertical: 14, paddingHorizontal: 16, borderRadius: 18, backgroundColor: stopColors.wash },
  helpTitle: { fontFamily: fonts.bodyExtraBold, fontSize: 15, lineHeight: 20, color: stopColors.ink },
  helpText: { fontFamily: fonts.bodyMedium, fontSize: 15, lineHeight: 21, color: stopColors.ink },
  buttons: { gap: 10 },
});
