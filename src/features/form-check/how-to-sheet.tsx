import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { Button, Card, Sheet } from '@/components/ui';
import { coachColors, colors, fonts, MAX_TEXT_GROWTH } from '@/constants/theme';
import { CloseButton } from '@/features/nutrition/add/close-button';

import { DemoFigure, Figure } from './figure';
import type { MoveProfile } from './moves/types';
import { formCheckColors } from './palette';

const AXEL = coachColors.axel;
// The tempo bar's steps, light to dark as the demo moves.
const TEMPO_SHADES = [colors.primary, formCheckColors.tempoLight, colors.primaryPressed];

/** How to do a move: the looping demo, three stills and what Axel watches for. */
export function HowToSheet({ move: open, onClose }: { move: MoveProfile | null; onClose: () => void }) {
  // Keeps showing the last move while the sheet slides away.
  const [last, setLast] = useState(open);
  if (open && open !== last) setLast(open);
  const move = open ?? last;
  return (
    <Sheet
      visible={open !== null}
      onClose={onClose}
      header={
        move ? (
          <View style={styles.header}>
            <View style={styles.headerText}>
              <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.eyebrow}>
                Axel · How to do it
              </Text>
              <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} accessibilityRole="header" style={styles.title}>
                {move.name}
              </Text>
            </View>
            <CloseButton onPress={onClose} />
          </View>
        ) : null
      }>
      {move ? <HowToBody move={move} onClose={onClose} /> : null}
    </Sheet>
  );
}

function HowToBody({ move, onClose }: { move: MoveProfile; onClose: () => void }) {
  const [playing, setPlaying] = useState(true);
  const total = move.tempo.reduce((sum, step) => sum + step.seconds, 0);
  const watched = move.cues.filter((cue) => !cue.safety);

  return (
    <>
      <ScrollView style={styles.scroll} contentContainerStyle={styles.body}>
        <Card style={styles.demoCard}>
          <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.seen}>
            {move.view === 'front' ? 'Seen from the front' : 'Seen from the side'}
          </Text>
          <View style={styles.demo}>
            <DemoFigure
              poses={[...move.keyPoses, move.keyPoses[0]]}
              tempo={move.tempo}
              size={160}
              color={colors.primaryPressed}
              playing={playing}
              accessibilityLabel={`${move.name}, ${move.view === 'front' ? 'from the front' : 'from the side'}`}
            />
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={playing ? 'Pause the demo' : 'Play the demo'}
            onPress={() => setPlaying((on) => !on)}
            style={styles.toggle}>
            <Svg width={16} height={16} viewBox="0 0 24 24">
              {playing ? (
                <Path d="M8 5v14M16 5v14" stroke={colors.text} strokeWidth={3.4} strokeLinecap="round" />
              ) : (
                <Path d="M8 5l11 7-11 7z" fill={colors.text} />
              )}
            </Svg>
          </Pressable>
          <View style={styles.tempo}>
            {move.tempo.map((step, i) => (
              <View key={step.label} style={{ flex: Math.max(step.seconds / total, 0.2) }}>
                <View style={[styles.tempoBar, { backgroundColor: TEMPO_SHADES[i % TEMPO_SHADES.length] }]} />
                <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.tempoLabel}>
                  {step.label}
                </Text>
              </View>
            ))}
          </View>
        </Card>

        <Card style={styles.stills}>
          {move.keyPoses.map((pose, i) => (
            <View key={i} style={styles.still}>
              <View style={styles.stillBox}>
                <View style={styles.number}>
                  <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.numberText}>
                    {i + 1}
                  </Text>
                </View>
                <Figure pose={pose} size={56} color={colors.primaryPressed} />
              </View>
              <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.caption}>
                {move.keyCaptions[i]}
              </Text>
            </View>
          ))}
        </Card>

        {watched.length ? (
          <View style={styles.watch}>
            <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} accessibilityRole="header" style={styles.heading}>
              What Axel watches for
            </Text>
            <View style={styles.chips}>
              {watched.map((cue) => (
                <View key={cue.id} style={styles.chip}>
                  <View style={styles.dot} />
                  <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.chipText}>
                    {cue.text}
                  </Text>
                </View>
              ))}
            </View>
          </View>
        ) : null}
      </ScrollView>
      <View style={styles.footer}>
        <Button title="Got it" onPress={onClose} />
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, paddingHorizontal: 16, paddingBottom: 8 },
  headerText: { flex: 1, gap: 2 },
  eyebrow: { fontFamily: fonts.bodyExtraBold, fontSize: 13, lineHeight: 18, color: AXEL.text },
  title: { fontFamily: fonts.headingHeavy, fontSize: 34, lineHeight: 40, letterSpacing: -0.5, color: colors.text },
  scroll: { flexShrink: 1 },
  body: { gap: 12, paddingHorizontal: 16, paddingBottom: 12 },
  demoCard: { gap: 10, paddingHorizontal: 14, paddingVertical: 12 },
  seen: { fontFamily: fonts.bodyBold, fontSize: 13, lineHeight: 18, color: colors.textSoft },
  demo: { height: 160, alignItems: 'center', justifyContent: 'center' },
  toggle: {
    position: 'absolute',
    top: 10,
    right: 10,
    width: 44,
    height: 44,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tempo: { flexDirection: 'row', gap: 4 },
  tempoBar: { height: 8, borderRadius: 4, marginBottom: 4 },
  tempoLabel: { fontFamily: fonts.bodyBold, fontSize: 13, lineHeight: 16, color: colors.text },
  stills: { flexDirection: 'row', gap: 8, padding: 12 },
  still: { flex: 1, gap: 6 },
  stillBox: { height: 64, borderRadius: 12, backgroundColor: colors.background, alignItems: 'center', justifyContent: 'center' },
  number: {
    position: 'absolute',
    top: 4,
    left: 4,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: colors.text,
    alignItems: 'center',
    justifyContent: 'center',
  },
  numberText: { fontFamily: fonts.bodyExtraBold, fontSize: 13, color: colors.onPrimary },
  caption: { fontFamily: fonts.bodySemiBold, fontSize: 13, lineHeight: 18, color: colors.text },
  watch: { gap: 8 },
  heading: { fontFamily: fonts.bodyExtraBold, fontSize: 17, lineHeight: 22, paddingLeft: 4, color: colors.text },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    minHeight: 36,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    borderRadius: 999,
    backgroundColor: AXEL.wash,
  },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: AXEL.ink },
  chipText: { fontFamily: fonts.bodyBold, fontSize: 15, color: colors.text },
  footer: { paddingHorizontal: 16, paddingTop: 4 },
});
