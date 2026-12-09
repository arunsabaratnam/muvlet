import { Alert, Linking, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/ui/button';
import { Sheet } from '@/components/ui/sheet';
import { colors, fonts } from '@/constants/theme';

import { TEXT_GROWTH } from '../styles';
import { useBusy } from '@/lib/use-busy';

import { pickPhoto, type PhotoSource } from './photos';

type PhotoSourceSheetProps = {
  visible: boolean;
  /** "Snap a meal" or "Scan a label". */
  title: string;
  /** A photo was taken or chosen, and kept under this name. */
  onPicked: (name: string) => void;
  onClose: () => void;
};

/** Take a photo with the camera or choose one from the library. */
export function PhotoSourceSheet({ visible, title, onPicked, onClose }: PhotoSourceSheetProps) {
  const { busy, run } = useBusy();

  const pick = (source: PhotoSource) =>
    run(async () => {
      const result = await pickPhoto(source);
      switch (result.status) {
        case 'picked':
          onPicked(result.name);
          return;
        case 'denied':
          Alert.alert(
            'Camera access is off',
            'Turn on Camera for muvlet in Settings, or choose a photo instead.',
            [
              { text: 'Not now', style: 'cancel' },
              { text: 'Open Settings', onPress: () => void Linking.openSettings() },
            ],
          );
          return;
        case 'unavailable':
          Alert.alert("The camera isn't available", 'Choose a photo from your library instead.');
          return;
        case 'failed':
          Alert.alert("Couldn't keep that photo", 'Your phone may be low on space. Free some up, then try again.');
          return;
        case 'cancelled':
          return;
      }
    });

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      header={
        <Text maxFontSizeMultiplier={TEXT_GROWTH} accessibilityRole="header" style={styles.title}>
          {title}
        </Text>
      }>
      <View style={styles.actions}>
        <Button title="Take a photo" disabled={busy} onPress={() => pick('camera')} />
        <Button title="Choose from photos" variant="secondary" disabled={busy} onPress={() => pick('library')} />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  title: {
    fontFamily: fonts.headingHeavy,
    fontSize: 22,
    color: colors.text,
  },
  actions: {
    gap: 12,
    paddingBottom: 8,
  },
});
