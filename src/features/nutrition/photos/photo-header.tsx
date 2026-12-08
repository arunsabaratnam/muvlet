import { Image } from 'expo-image';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { colors, fonts } from '@/constants/theme';

import { BackButton } from '../add/back-button';
import { plateColors, TEXT_GROWTH } from '../styles';

import { photoSource } from './photos';

type PhotoHeaderProps = {
  /** The photo's stored name. */
  photo: string;
  /** What the photo is of, for VoiceOver: "Your photo of this meal". */
  label: string;
  onRetake: () => void;
};

function CameraIcon() {
  return (
    <Svg width={18} height={18} viewBox="0 0 24 24">
      <Path
        d="M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"
        fill="none"
        stroke={colors.text}
        strokeWidth={2.2}
        strokeLinejoin="round"
      />
      <Circle cx={12} cy={13} r={3.5} fill="none" stroke={colors.text} strokeWidth={2.2} />
    </Svg>
  );
}

/** The photo across the top of a result, with Back and Retake over it. */
export function PhotoHeader({ photo, label, onRetake }: PhotoHeaderProps) {
  return (
    <View style={styles.header}>
      <Image
        testID="photo-header"
        source={{ uri: photoSource(photo) ?? undefined }}
        style={StyleSheet.absoluteFill}
        contentFit="cover"
        accessibilityLabel={label}
      />
      <View style={styles.bar}>
        <BackButton />
        <Pressable accessibilityRole="button" onPress={onRetake} style={styles.retake}>
          <CameraIcon />
          <Text maxFontSizeMultiplier={TEXT_GROWTH} style={styles.retakeText}>
            Retake
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    height: 300,
    backgroundColor: plateColors.backdrop,
  },
  bar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 16,
    paddingHorizontal: 16,
  },
  retake: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 16,
    borderRadius: 999,
    backgroundColor: colors.surface,
  },
  retakeText: {
    fontFamily: fonts.bodyBold,
    fontSize: 15,
    color: colors.text,
  },
});
