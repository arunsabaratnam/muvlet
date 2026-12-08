import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/ui/button';
import { colors, fonts } from '@/constants/theme';
import {
  ageOptions,
  DEFAULT_ANSWERS,
  heightOptions,
  nearestRow,
  weightOptions,
  type Sex,
  type WheelOptions,
} from '@/features/onboarding/answers';
import { WheelSheet } from '@/features/onboarding/wheel-sheet';

import { BackButton } from '../add/back-button';
import { useLeaveGuard } from '../leave-guard';
import { useNutritionSettings, type Details } from '../settings-store';
import { food, TEXT_GROWTH } from '../styles';

import { ChoiceGroup } from './choice-group';
import { ValueRow } from './value-row';


// Height, weight and age, each picked on onboarding's wheel.
const PICKERS = {
  height: { label: 'Height', title: 'Your height', field: 'heightCm', options: (d: Details) => heightOptions(d.heightUnits) },
  weight: { label: 'Weight', title: 'Your weight', field: 'weightKg', options: (d: Details) => weightOptions(d.weightUnits) },
  age: { label: 'Age', title: 'Your age', field: 'age', options: () => ageOptions() },
} satisfies Record<string, { label: string; title: string; field: keyof Details; options: (d: Details) => WheelOptions }>;
type Picker = keyof typeof PICKERS;

const TINT = { ink: colors.primary, shade: colors.primaryPressed, wash: '#E4ECFF' };

/** Space above and below the footer's button. */
const FOOTER_PAD = 12;

/** Height, weight and age, added after skipping About you, so Food can set daily targets. */
export default function DetailsScreen() {
  const insets = useSafeAreaInsets();
  const { answers, saveDetails } = useNutritionSettings();
  const base = answers ?? DEFAULT_ANSWERS;
  const [details, setDetails] = useState<Details>(base);
  // The age shows its starting value until someone has seen it on the wheel: a teen who left
  // the starting 28 would get an adult's calorie target.
  const [ageChosen, setAgeChosen] = useState(!!answers?.aboutDone && !answers.skippedAbout);
  // The sheet keeps its last picker while it fades out.
  const [sheet, setSheet] = useState<{ picker: Picker; open: boolean }>({ picker: 'height', open: false });
  const [busy, setBusy] = useState(false);

  // Leaving asks first once a detail differs from what's saved, or an age has been chosen.
  const fields = ['sex', 'heightCm', 'weightKg', 'age', 'heightUnits', 'weightUnits'] as const;
  const changed =
    fields.some((field) => details[field] !== base[field]) ||
    ageChosen !== (!!answers?.aboutDone && !answers.skippedAbout);
  const { allowLeave } = useLeaveGuard(changed);

  const rowOf = (picker: Picker) => {
    const { field, options } = PICKERS[picker];
    const { labels, values } = options(details);
    return { labels, values, index: nearestRow(values, details[field] as number) };
  };
  const shown = PICKERS[sheet.picker];
  const wheel = rowOf(sheet.picker);

  const save = async () => {
    setBusy(true);
    try {
      await saveDetails(details);
      allowLeave();
      router.back();
    } catch {
      Alert.alert("Couldn't save that", 'Check your phone has space, then try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <SafeAreaView edges={['top']} style={food.screen}>
      <ScrollView contentContainerStyle={[food.content, styles.content]}>
        <View style={styles.header}>
          <BackButton />
          <Text maxFontSizeMultiplier={TEXT_GROWTH} accessibilityRole="header" style={food.title}>
            Your details
          </Text>
        </View>

        <View style={styles.section}>
          <Text maxFontSizeMultiplier={TEXT_GROWTH} style={styles.sectionTitle}>
            Calculate calories as
          </Text>
          <ChoiceGroup<Sex>
            options={['Male', 'Female']}
            value={details.sex}
            onChange={(sex) => setDetails({ ...details, sex })}
          />
        </View>

        <View style={[food.card, styles.list]}>
          {(Object.keys(PICKERS) as Picker[]).map((picker, i) => {
            const { labels, index } = rowOf(picker);
            const { label } = PICKERS[picker];
            const open = picker !== 'age' || ageChosen;
            return (
              <ValueRow
                key={picker}
                label={label}
                value={open ? labels[index] : 'Choose'}
                accessibilityLabel={`${label}, ${open ? labels[index] : 'not chosen'}`}
                onPress={() => setSheet({ picker, open: true })}
                last={i === 2}
              />
            );
          })}
        </View>
      </ScrollView>

      {/* The tab bar steps aside here, so the footer clears the home indicator itself. */}
      <View style={[styles.footer, { paddingBottom: FOOTER_PAD + insets.bottom }]}>
        <Button title="Save" disabled={!details.sex || !ageChosen || busy} onPress={save} />
      </View>

      <WheelSheet
        visible={sheet.open}
        title={shown.title}
        label={shown.label}
        options={wheel.labels}
        index={wheel.index}
        tint={TINT}
        header={
          sheet.picker === 'age' ? null : (
            <View style={styles.units}>
              {sheet.picker === 'height' ? (
                <ChoiceGroup
                  options={['ft', 'cm'] as const}
                  value={details.heightUnits}
                  onChange={(heightUnits) => setDetails({ ...details, heightUnits })}
                />
              ) : (
                <ChoiceGroup
                  options={['lb', 'kg'] as const}
                  value={details.weightUnits}
                  onChange={(weightUnits) => setDetails({ ...details, weightUnits })}
                />
              )}
            </View>
          )
        }
        onChange={(index) => setDetails({ ...details, [shown.field]: wheel.values[index] })}
        onClose={() => {
          // Closing the age wheel on the age it shows counts as choosing it.
          if (sheet.picker === 'age') setAgeChosen(true);
          setSheet({ ...sheet, open: false });
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  content: {
    gap: 24,
  },
  header: {
    gap: 10,
    alignItems: 'flex-start',
  },
  section: {
    gap: 10,
  },
  sectionTitle: {
    fontFamily: fonts.bodyBold,
    fontSize: 14,
    color: colors.textSoft,
  },
  list: {
    overflow: 'hidden',
  },
  units: {
    width: 140,
  },
  // The tab bar steps aside on this page, so the footer adds the home-indicator inset itself.
  footer: {
    paddingHorizontal: 16,
    paddingTop: FOOTER_PAD,
    borderTopWidth: 1,
    borderTopColor: colors.surfaceMuted,
    backgroundColor: colors.surface,
  },
});
