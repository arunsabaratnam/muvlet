import { router, useLocalSearchParams } from 'expo-router';
import { useEffect } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import Animated, { Easing, Keyframe } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/ui';
import { badgeColors, colors, fonts, levelColors } from '@/constants/theme';

import { BADGES, isEarned, type Badge } from './badges';
import { CoinBadge } from './coin-badge';

/*
 * The moment a badge is earned: the plate pops like a coin, then its name rises in. For now it
 * opens when you tap an earned badge; once progress is saved it will follow the workout that
 * earned it. A badge that doesn't exist or isn't earned never gets a moment.
 */

const EASE = Easing.bezier(0.22, 1, 0.36, 1);

const HALO = new Keyframe({
  0: { opacity: 0, transform: [{ scale: 0.6 }] },
  60: { opacity: 1, transform: [{ scale: 1.06 }], easing: EASE },
  100: { opacity: 1, transform: [{ scale: 1 }] },
})
  .delay(80)
  .duration(420);

/** Fades in while rising 16pt, starting `delay` ms after the screen opens. */
function rise(delay: number, duration = 380) {
  return new Keyframe({
    0: { opacity: 0, transform: [{ translateY: 16 }] },
    100: { opacity: 1, transform: [{ translateY: 0 }], easing: EASE },
  })
    .delay(delay)
    .duration(duration);
}

/** Back where you came from; opened straight from a link, to all badges instead of nowhere. */
function leave() {
  if (router.canGoBack()) router.back();
  else router.replace('/progress/badges');
}

export default function BadgeMomentScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const badge = BADGES.find((candidate) => candidate.id === id);
  const earned = badge !== undefined && isEarned(badge);

  useEffect(() => {
    if (!earned) leave();
  }, [earned]);

  return earned ? <Moment badge={badge} /> : null;
}

function Moment({ badge }: { badge: Badge }) {
  // A full-screen modal gets no safe-area padding of its own (SafeAreaView measured 0 here),
  // so take the app's insets and keep clear of the notch and the home indicator.
  const insets = useSafeAreaInsets();
  return (
    <View
      testID="badge-moment"
      style={[styles.screen, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
      {/* Scrolls only when large text makes the words too tall; Continue stays on screen. */}
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.body}
        showsVerticalScrollIndicator={false}>
        <View
          accessible
          accessibilityRole="image"
          accessibilityLabel={`The ${badge.name} badge, in ${badge.metal}`}
          style={styles.stage}>
          <Animated.View
            entering={HALO}
            style={[styles.halo, { backgroundColor: badgeColors.halo[badge.metal] }]}
          />
          <View style={styles.coin}>
            <CoinBadge badge={badge} />
          </View>
        </View>

        <Animated.Text entering={rise(1450, 360)} style={styles.eyebrow}>
          NEW BADGE
        </Animated.Text>
        <Animated.Text entering={rise(1530)} accessibilityRole="header" style={styles.name}>
          {badge.name}
        </Animated.Text>
        <Animated.Text entering={rise(1630)} style={styles.line}>
          {badge.line}
        </Animated.Text>
      </ScrollView>

      <Animated.View entering={rise(2050, 320)} style={styles.actions}>
        <Button title="Continue" onPress={leave} />
      </Animated.View>
    </View>
  );
}

const STAGE = 240;
const COIN = 168;
/** Space kept above the stage: the coin hops 120pt from 36pt inside it. */
const HOP_ROOM = 100;

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    paddingHorizontal: 24,
    backgroundColor: colors.surface,
  },
  // The jump rises above the stage, so nothing here clips.
  scroll: {
    overflow: 'visible',
  },
  // The badge and its words sit in the middle, with room above for the coin's 120pt hop.
  body: {
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: HOP_ROOM,
  },
  stage: {
    width: STAGE,
    height: STAGE,
  },
  halo: {
    ...StyleSheet.absoluteFill,
    borderRadius: STAGE / 2,
  },
  coin: {
    position: 'absolute',
    left: (STAGE - COIN) / 2,
    top: (STAGE - COIN) / 2,
  },
  eyebrow: {
    marginTop: 36,
    fontFamily: fonts.bodyExtraBold,
    fontSize: 13,
    letterSpacing: 1,
    color: levelColors.shade,
  },
  name: {
    marginTop: 6,
    fontFamily: fonts.headingHeavy,
    fontSize: 31,
    lineHeight: 36,
    letterSpacing: -0.5,
    textAlign: 'center',
    color: colors.text,
  },
  line: {
    marginTop: 8,
    fontFamily: fonts.bodyBold,
    fontSize: 16,
    lineHeight: 22,
    textAlign: 'center',
    color: colors.textMuted,
  },
  actions: {
    marginTop: 'auto',
    paddingTop: 12,
    paddingBottom: 12,
  },
});
