import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { Button } from '@/components/ui/button';
import { Sheet } from '@/components/ui/sheet';
import { colors, fonts, MAX_TEXT_GROWTH } from '@/constants/theme';

type SwitchSheetProps = {
  visible: boolean;
  name: string;
  /** The plan the person is on now, if any. */
  current: string | null;
  busy: boolean;
  onSwitch: () => void;
  onClose: () => void;
};

function ClockIcon() {
  return (
    <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke={colors.textSoft} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <Circle cx={12} cy={12} r={9} />
      <Path d="M12 7v5l3 2" />
    </Svg>
  );
}

/** Confirming a switch to another plan (board 7). */
export function SwitchSheet({ visible, name, current, busy, onSwitch, onClose }: SwitchSheetProps) {
  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      header={
        <Text accessibilityRole="header" maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.title}>
          {`Switch to ${name}?`}
        </Text>
      }>
      <View style={styles.body}>
        <View style={styles.point}>
          <ClockIcon />
          <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.pointText}>
            Switching keeps your history.
          </Text>
        </View>
        <Button title="Switch plans" onPress={onSwitch} disabled={busy} />
        <Button title={current ? `Keep ${current}` : 'Not now'} variant="secondary" onPress={onClose} />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  title: {
    fontFamily: fonts.heading,
    fontSize: 22,
    color: colors.text,
  },
  body: {
    gap: 12,
  },
  point: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  pointText: {
    flex: 1,
    fontFamily: fonts.body,
    fontSize: 16,
    color: colors.textSoft,
  },
});
