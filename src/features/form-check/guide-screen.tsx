import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, Linking, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, G, Path } from 'react-native-svg';

import { Button, Card } from '@/components/ui';
import { coachColors, colors, fonts, MAX_TEXT_GROWTH, stopColors, workoutChipColors } from '@/constants/theme';
import { BackButton } from '@/features/nutrition/add/back-button';

import { HowToSheet } from './how-to-sheet';
import { SupportBadge } from './library-row';
import { moveById, todaysMoves } from './moves/profiles';
import type { Goal, Kind, MoveProfile } from './moves/types';
import { formCheckColors } from './palette';
import { goalOf, sideOf } from './route-move';
import { useFormCheck } from './store';
import type { Side } from './tracking';

const AXEL = coachColors.axel;
const SETS = 3;
const FOOTER_PAD = 12;

const KIND_COLORS: Record<Kind, { wash: string; ink: string }> = {
  ...workoutChipColors,
  core: formCheckColors.core,
};
const KIND_LABELS: Record<Kind, string> = { push: 'Push', pull: 'Pull', legs: 'Legs', core: 'Core', stretch: 'Stretch' };

/** A move the camera can't follow, or a tracked one with the camera off: read how, then log the reps you did. */
export default function GuideScreen() {
  const { move: id, camera, goal, side } = useLocalSearchParams<{ move?: string; camera?: string; goal?: string; side?: string }>();
  const move = id ? moveById(id) : undefined;
  if (!move) return <Redirect href="/form-check" />;
  // From a session, the side and goal chosen in setup; otherwise the move's own goal.
  return <Guide move={move} cameraOff={camera === 'off'} goal={goalOf(move, goal)} side={sideOf(side)} />;
}

/** The weight in today's plan for this move, e.g. '3 × 12 · 30 lb' gives '30 lb'. */
const plannedWeight = (move: MoveProfile) =>
  todaysMoves()
    .find((item) => item.move.id === move.id)
    ?.detail.match(/·\s*(\d+(?:\.\d+)?\s*lb)\s*$/)?.[1];

function Guide({ move, cameraOff, goal: planned, side }: { move: MoveProfile; cameraOff: boolean; goal: Goal; side?: Side }) {
  const insets = useSafeAreaInsets();
  const { saveResult } = useFormCheck();
  const [howTo, setHowTo] = useState<MoveProfile | null>(null);
  const hold = planned.type === 'hold';
  const goal = planned.type === 'hold' ? planned.seconds : planned.reps;
  const step = hold ? 5 : 1;
  const max = hold ? 600 : 99;
  const [amount, setAmount] = useState(goal);
  const [set, setSet] = useState(1);
  const [saving, setSaving] = useState(false);

  const guide = move.guide;
  const tracked = move.support !== 'guide';
  const setUp = guide?.setUp ?? [];
  const check = guide ? guide.check : move.cues.filter((cue) => !cue.safety).map((cue) => cue.text);
  const weight = plannedWeight(move);
  const label = hold ? 'Seconds you held' : weight ? `${weight} · reps you did` : 'Reps you did';
  const done = set > SETS;
  const kind = KIND_COLORS[move.kind];

  const log = async () => {
    if (saving) return;
    setSaving(true);
    const now = Date.now();
    try {
      await saveResult({
        id: `${move.id}-${now}`,
        move: move.id,
        ...(side ? { side } : {}),
        goal: planned,
        ...(hold ? { reps: 0, holdSeconds: amount } : { reps: amount }),
        records: [],
        endedAt: now,
      });
      setSet((n) => n + 1);
    } catch {
      Alert.alert("Couldn't save that", 'Try logging the set again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <SafeAreaView edges={['top']} style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content}>
        <BackButton />

        <View style={styles.head}>
          <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} accessibilityRole="header" style={styles.title}>
            {move.name}
          </Text>
          <View style={styles.chips}>
            <Chip label={KIND_LABELS[move.kind]} background={kind.wash} color={kind.ink} />
            <Chip label={move.equipment} background={colors.surface} color={colors.text} border />
            <SupportBadge label="Guide" />
          </View>
        </View>

        {guide ? (
          <View style={styles.why}>
            <Svg width={22} height={22} viewBox="0 0 24 24" style={styles.whyIcon}>
              <G fill="none" stroke={colors.textSoft} strokeWidth={2} strokeLinejoin="round">
                <Path d="M4 8h3l2-3h6l2 3h3v11H4z" />
                <Circle cx={12} cy={13} r={3.5} />
              </G>
              <Path d="M3 3l18 18" stroke={colors.textSoft} strokeWidth={2} strokeLinecap="round" />
            </Svg>
            <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.whyText}>
              {guide.why}
            </Text>
          </View>
        ) : null}

        {tracked && cameraOff ? (
          <View style={styles.banner}>
            <View style={styles.bang}>
              <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.bangText}>
                !
              </Text>
            </View>
            <View style={styles.bannerText}>
              {Platform.OS === 'ios' ? (
                <>
                  <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.bannerTitle}>
                    Camera is off for muvlet
                  </Text>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Turn it on in Settings"
                    onPress={() => Linking.openSettings()}
                    style={styles.bannerLink}>
                    <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.bannerLinkText}>
                      Turn it on in Settings
                    </Text>
                  </Pressable>
                </>
              ) : (
                <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.bannerTitle}>
                  The camera check is on iPhone for now.
                </Text>
              )}
            </View>
          </View>
        ) : null}

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="How to do it"
          onPress={() => setHowTo(move)}
          style={styles.howTo}>
          <View style={styles.dot}>
            <Svg width={10} height={10} viewBox="0 0 24 24">
              <Path d="M8 4l13 8-13 8z" fill={colors.surface} />
            </Svg>
          </View>
          <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.howToText}>
            How to do it
          </Text>
        </Pressable>

        {setUp.length ? <List title="Set up" items={setUp} numbered /> : null}
        {tracked ? <List title="How it goes" items={move.keyCaptions} numbered /> : null}

        {guide?.feel ? (
          <View style={styles.feel}>
            <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.eyebrow}>
              Axel · What to feel
            </Text>
            <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.feelText}>
              {guide.feel}
            </Text>
          </View>
        ) : null}

        {check.length ? <List title="Check yourself" items={check} /> : null}
      </ScrollView>

      {/* The tab bar steps aside here, so the footer clears the home indicator itself. */}
      <View style={[styles.footer, { paddingBottom: FOOTER_PAD + insets.bottom }]}>
        <View style={styles.logger}>
          <View style={styles.loggerText}>
            <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.setLine}>
              {done ? `All ${SETS} sets logged` : `Set ${set} of ${SETS}`}
            </Text>
            {done ? null : (
              <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.label}>
                {label}
              </Text>
            )}
          </View>
          {done ? null : (
            <>
              <Step
                label={hold ? 'Less time' : 'Fewer reps'}
                plus={false}
                onPress={() => setAmount((n) => Math.max(0, n - step))}
              />
              <Text maxFontSizeMultiplier={1} style={styles.number}>
                {amount}
              </Text>
              <Step
                label={hold ? 'More time' : 'More reps'}
                plus
                onPress={() => setAmount((n) => Math.min(max, n + step))}
              />
            </>
          )}
        </View>
        {done ? (
          <Button title="Done" onPress={() => router.dismissTo('/form-check')} />
        ) : (
          <Button title={`Log set ${set}`} onPress={log} />
        )}
      </View>

      <HowToSheet move={howTo} onClose={() => setHowTo(null)} />
    </SafeAreaView>
  );
}

function List({ title, items, numbered }: { title: string; items: readonly string[]; numbered?: boolean }) {
  return (
    <Card style={styles.list}>
      <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} accessibilityRole="header" style={styles.heading}>
        {title}
      </Text>
      {items.map((item, i) => (
        <View key={item} style={styles.row}>
          <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.bullet}>
            {numbered ? `${i + 1}.` : '•'}
          </Text>
          <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.item}>
            {item}
          </Text>
        </View>
      ))}
    </Card>
  );
}

function Chip({ label, background, color, border }: { label: string; background: string; color: string; border?: boolean }) {
  return (
    <View style={[styles.chip, { backgroundColor: background }, border && styles.chipBorder]}>
      <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={[styles.chipText, { color }]}>
        {label}
      </Text>
    </View>
  );
}

function Step({ label, plus, onPress }: { label: string; plus: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={styles.step}>
      <Svg width={20} height={20} viewBox="0 0 24 24">
        <Path
          d={plus ? 'M5 12H19 M12 5V19' : 'M5 12H19'}
          stroke={colors.primaryPressed}
          strokeWidth={3.6}
          strokeLinecap="round"
        />
      </Svg>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { gap: 12, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 24, alignItems: 'stretch' },
  head: { gap: 8 },
  title: { fontFamily: fonts.headingHeavy, fontSize: 30, lineHeight: 36, letterSpacing: -0.4, color: colors.text },
  chips: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 },
  chip: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  chipBorder: { borderWidth: 1, borderColor: colors.border },
  chipText: { fontFamily: fonts.bodyBold, fontSize: 13, lineHeight: 18 },
  why: { padding: 14, borderRadius: 18, backgroundColor: colors.surfaceMuted, flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
  whyIcon: { marginTop: 1 },
  whyText: { flex: 1, fontFamily: fonts.bodyMedium, fontSize: 15, lineHeight: 21, color: colors.text },
  banner: {
    backgroundColor: stopColors.wash,
    borderRadius: 20,
    paddingVertical: 12,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  bang: { width: 24, height: 24, borderRadius: 12, backgroundColor: stopColors.ink, alignItems: 'center', justifyContent: 'center' },
  bangText: { fontFamily: fonts.bodyExtraBold, fontSize: 15, color: stopColors.wash },
  bannerText: { flex: 1, gap: 2 },
  bannerTitle: { fontFamily: fonts.bodyExtraBold, fontSize: 15, lineHeight: 20, color: stopColors.ink },
  bannerLink: { minHeight: 44, justifyContent: 'center' },
  bannerLinkText: { fontFamily: fonts.bodyBold, fontSize: 15, lineHeight: 20, color: stopColors.ink, textDecorationLine: 'underline' },
  howTo: {
    alignSelf: 'flex-start',
    minHeight: 46,
    paddingLeft: 10,
    paddingRight: 14,
    borderRadius: 14,
    backgroundColor: AXEL.wash,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  dot: { width: 24, height: 24, borderRadius: 12, backgroundColor: AXEL.shade, alignItems: 'center', justifyContent: 'center' },
  howToText: { fontFamily: fonts.bodyExtraBold, fontSize: 15, color: colors.text },
  list: { paddingVertical: 14, paddingHorizontal: 16, gap: 6 },
  heading: { fontFamily: fonts.bodyExtraBold, fontSize: 17, lineHeight: 22, color: colors.text },
  row: { flexDirection: 'row', gap: 8 },
  bullet: { width: 18, fontFamily: fonts.bodyBold, fontSize: 15, lineHeight: 21, color: colors.textSoft },
  item: { flex: 1, fontFamily: fonts.bodyMedium, fontSize: 15, lineHeight: 21, color: colors.text },
  feel: { padding: 14, paddingHorizontal: 16, borderRadius: 20, backgroundColor: AXEL.wash, gap: 4 },
  eyebrow: { fontFamily: fonts.bodyExtraBold, fontSize: 13, lineHeight: 18, color: AXEL.text },
  feelText: { fontFamily: fonts.bodyBold, fontSize: 16, lineHeight: 22, color: colors.text },
  footer: {
    paddingHorizontal: 16,
    paddingTop: FOOTER_PAD,
    gap: 12,
    borderTopWidth: 1,
    borderTopColor: colors.surfaceMuted,
    backgroundColor: colors.surface,
  },
  logger: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  loggerText: { flex: 1, minWidth: 0 },
  setLine: { fontFamily: fonts.bodyExtraBold, fontSize: 15, lineHeight: 20, color: colors.text },
  label: { fontFamily: fonts.bodySemiBold, fontSize: 13, lineHeight: 18, color: colors.textSoft },
  step: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: coachColors.rex.wash,
    borderWidth: 1,
    borderBottomWidth: 4,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  number: {
    minWidth: 40,
    textAlign: 'center',
    fontFamily: fonts.headingHeavy,
    fontSize: 28,
    lineHeight: 34,
    color: colors.primaryPressed,
  },
});
