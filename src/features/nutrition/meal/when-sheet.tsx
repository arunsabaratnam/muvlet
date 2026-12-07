import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { Button } from '@/components/ui/button';
import { Sheet } from '@/components/ui/sheet';
import { colors, fonts } from '@/constants/theme';

import { addDays, clockLabel, dayLabel, SLOT_LABELS } from '../log/dates';
import type { Slot } from '../log/types';
import { TEXT_GROWTH } from '../styles';

export type When = { day: string; slot: Slot; time: string };

const SLOTS: Slot[] = ['breakfast', 'lunch', 'dinner', 'snack'];
/** How far back "Pick" reaches. */
const PICK_DAYS = 14;

/** Moves a time on by `minutes`, staying within the day. */
export function stepTime(time: string, minutes: number) {
  const [h, m] = time.split(':').map(Number);
  const total = Math.min(Math.max(h * 60 + m + minutes, 0), 23 * 60 + 59);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(Math.floor(total / 60))}:${pad(total % 60)}`;
}

type Choice = { label: string; spoken?: string; on: boolean; onPress: () => void };

function Choices({ choices, columns }: { choices: Choice[]; columns: number }) {
  return (
    <View style={styles.choices}>
      {choices.map((choice) => (
        <Pressable
          key={choice.label}
          accessibilityRole="radio"
          accessibilityLabel={choice.spoken ?? choice.label}
          accessibilityState={{ checked: choice.on }}
          onPress={choice.onPress}
          style={[styles.choice, { flexBasis: `${100 / columns - 3}%` }, choice.on && styles.choiceOn]}>
          <Text maxFontSizeMultiplier={TEXT_GROWTH} style={[styles.choiceText, choice.on && styles.choiceTextOn]}>{choice.label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

function Stepper({ direction, label, onPress }: { direction: -1 | 1; label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={styles.step}>
      <Svg width={18} height={18} viewBox="0 0 24 24">
        <Path
          d={direction < 0 ? 'M5 12h14' : 'M12 5v14M5 12h14'}
          stroke={colors.text}
          strokeWidth={2.4}
          strokeLinecap="round"
        />
      </Svg>
    </Pressable>
  );
}

function WhenForm({ value, today, onDone }: { value: When; today: string; onDone: (when: When) => void }) {
  const [when, setWhen] = useState(value);
  const yesterday = addDays(today, -1);
  const [picking, setPicking] = useState(when.day !== today && when.day !== yesterday);
  const set = (changes: Partial<When>) => setWhen({ ...when, ...changes });
  const earlier = Array.from({ length: PICK_DAYS - 1 }, (_, i) => addDays(today, -(i + 2)));

  return (
    <View style={styles.form}>
      <View style={styles.group}>
        <Text maxFontSizeMultiplier={TEXT_GROWTH} style={styles.label}>Day</Text>
        <Choices
          columns={3}
          choices={[
            { label: 'Yesterday', on: !picking && when.day === yesterday, onPress: () => { setPicking(false); set({ day: yesterday }); } },
            { label: 'Today', on: !picking && when.day === today, onPress: () => { setPicking(false); set({ day: today }); } },
            { label: 'Pick', spoken: 'Pick a day', on: picking, onPress: () => setPicking(true) },
          ]}
        />
        {picking ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.days}>
            {earlier.map((day) => (
              <Pressable
                key={day}
                accessibilityRole="radio"
                accessibilityState={{ checked: when.day === day }}
                onPress={() => set({ day })}
                style={[styles.choice, styles.dayChip, when.day === day && styles.choiceOn]}>
                <Text maxFontSizeMultiplier={TEXT_GROWTH} style={[styles.choiceText, when.day === day && styles.choiceTextOn]}>
                  {dayLabel(day, today)}
                </Text>
              </Pressable>
            ))}
          </ScrollView>
        ) : null}
      </View>

      <View style={styles.group}>
        <Text maxFontSizeMultiplier={TEXT_GROWTH} style={styles.label}>Meal</Text>
        <Choices
          columns={2}
          choices={SLOTS.map((slot) => ({
            label: SLOT_LABELS[slot],
            on: when.slot === slot,
            onPress: () => set({ slot }),
          }))}
        />
      </View>

      <View style={styles.time}>
        <Text maxFontSizeMultiplier={TEXT_GROWTH} style={styles.timeLabel}>Time</Text>
        <View style={styles.timeControls}>
          <Stepper direction={-1} label="30 minutes earlier" onPress={() => set({ time: stepTime(when.time, -30) })} />
          <Text maxFontSizeMultiplier={TEXT_GROWTH} style={styles.timeValue}>{`${clockLabel(when.time)} ${Number(when.time.slice(0, 2)) < 12 ? 'AM' : 'PM'}`}</Text>
          <Stepper direction={1} label="30 minutes later" onPress={() => set({ time: stepTime(when.time, 30) })} />
        </View>
      </View>

      <Button title="Done" onPress={() => onDone(when)} />
    </View>
  );
}

type WhenSheetProps = {
  visible: boolean;
  value: When;
  today: string;
  onDone: (when: When) => void;
  onClose: () => void;
};

/** When a meal was eaten: another day (to log one you forgot), which meal, and the time. */
export function WhenSheet({ visible, value, today, onDone, onClose }: WhenSheetProps) {
  return (
    <Sheet visible={visible} onClose={onClose} header={<Text maxFontSizeMultiplier={TEXT_GROWTH} style={styles.title}>When</Text>}>
      {visible ? <WhenForm value={value} today={today} onDone={onDone} /> : null}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  title: {
    fontFamily: fonts.headingHeavy,
    fontSize: 24,
    color: colors.text,
  },
  form: {
    gap: 20,
    paddingTop: 8,
  },
  group: {
    gap: 10,
  },
  label: {
    fontFamily: fonts.bodyBold,
    fontSize: 14,
    color: colors.textMuted,
  },
  choices: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  choice: {
    flexGrow: 1,
    minHeight: 48,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  choiceOn: {
    borderWidth: 2,
    borderColor: colors.primary,
    backgroundColor: '#F2F6FF',
  },
  choiceText: {
    fontFamily: fonts.bodyBold,
    fontSize: 15,
    color: colors.text,
  },
  choiceTextOn: {
    fontFamily: fonts.bodyExtraBold,
  },
  days: {
    gap: 8,
  },
  dayChip: {
    flexGrow: 0,
  },
  time: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 56,
    paddingLeft: 18,
    paddingRight: 8,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.border,
  },
  timeLabel: {
    fontFamily: fonts.bodySemiBold,
    fontSize: 16,
    color: colors.text,
  },
  timeControls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  timeValue: {
    minWidth: 84,
    textAlign: 'center',
    fontFamily: fonts.bodyBold,
    fontSize: 16,
    color: colors.text,
  },
  step: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: colors.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
