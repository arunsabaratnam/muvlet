import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import { Button } from '@/components/ui';
import { colors, fonts, MAX_TEXT_GROWTH } from '@/constants/theme';
import { BackButton } from '@/features/nutrition/add/back-button';
import { CoachStill } from '@/features/today/coach-face';

import { formCheckColors } from '../palette';

const ROWS = ['Video never leaves this phone', 'Nothing is recorded or saved', "On screen you're an outline, not video"];

/** The first time: why the camera, before iOS asks. */
export function CameraAsk({ asking, error, onAsk, onGuide, onBack }: {
  asking: boolean;
  error: boolean;
  onAsk: () => void;
  onGuide: () => void;
  onBack: () => void;
}) {
  return (
    <SafeAreaView edges={['top', 'bottom']} style={styles.screen}>
      <View style={styles.content}>
        <View style={styles.back}>
          <BackButton onPress={onBack} />
        </View>
        <View style={styles.head}>
          <CoachStill coach="axel" size={130} />
          <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} accessibilityRole="header" style={styles.title}>
            I need your camera to see your form
          </Text>
        </View>
        <View style={styles.list}>
          {ROWS.map((row, i) => (
            <View key={row} style={[styles.row, i < ROWS.length - 1 && styles.rowLine]}>
              <View style={styles.tick}>
                <Svg width={14} height={14} viewBox="0 0 24 24">
                  <Path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke={formCheckColors.good.ink} strokeWidth={3.4} strokeLinecap="round" strokeLinejoin="round" />
                </Svg>
              </View>
              <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.rowText}>{row}</Text>
            </View>
          ))}
        </View>
      </View>
      <View style={styles.footer}>
        {error ? (
          <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} accessibilityRole="alert" style={styles.error}>
            {"Couldn't ask for the camera. Try again, or use the guide."}
          </Text>
        ) : null}
        <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.note}>
          Your iPhone asks next. You can change it in Settings any time.
        </Text>
        <Button title="Turn on the camera" disabled={asking} onPress={onAsk} />
        <Button title="Use the guide instead" variant="secondary" onPress={onGuide} />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background, justifyContent: 'space-between' },
  content: { paddingHorizontal: 16, paddingTop: 12, gap: 16 },
  back: { alignItems: 'flex-start' },
  head: { alignItems: 'center', gap: 14 },
  title: { textAlign: 'center', fontFamily: fonts.headingHeavy, fontSize: 28, lineHeight: 34, letterSpacing: -0.4, color: colors.text },
  list: { paddingHorizontal: 16, paddingVertical: 4, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 20 },
  row: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 14 },
  rowLine: { borderBottomWidth: 1, borderBottomColor: colors.surfaceMuted },
  tick: { width: 28, height: 28, borderRadius: 14, backgroundColor: formCheckColors.good.wash, alignItems: 'center', justifyContent: 'center' },
  rowText: { flex: 1, fontFamily: fonts.bodyBold, fontSize: 15, lineHeight: 21, color: colors.text },
  footer: { paddingHorizontal: 16, paddingBottom: 12, gap: 10 },
  note: { textAlign: 'center', fontFamily: fonts.bodySemiBold, fontSize: 13, lineHeight: 18, color: colors.textSoft },
  error: { textAlign: 'center', fontFamily: fonts.bodyBold, fontSize: 14, lineHeight: 18, color: formCheckColors.dont },
});
