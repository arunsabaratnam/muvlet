import type { Tabs } from 'expo-router';
import { useEffect, useRef, useState, type ComponentProps, type ReactNode } from 'react';
import { Pressable, StyleSheet, View, type ColorValue } from 'react-native';
import Animated, {
  Easing,
  interpolateColor,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, G, Path } from 'react-native-svg';

import { colors, fonts, tabColors } from '@/constants/theme';
import { LiveBar } from '@/features/workouts/logger/live-bar';

type TabBarProps = Parameters<NonNullable<ComponentProps<typeof Tabs>['tabBar']>>[0];

// Line icons from the mockup, drawn on a 24 × 24 grid.
const ICONS: Record<string, string> = {
  today: 'M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z',
  workouts: 'M6 7v10M18 7v10M3 10v4M21 10v4M6 12h12',
  food: 'M7 3v8a2 2 0 0 0 2 2v8M11 3v8M9 3v8M17 21V3c-2 1-3 4-3 8h3',
  progress: 'M4 20V10M10 20V4M16 20v-7M22 20H2',
};

const FORM_CHECK = 'form-check';

// The bar is this tall above the home indicator.
const BAR_HEIGHT = 66;
// The space either side of a tab's pill.
const TAB_GAP = 8;

// Timed, not sprung, so the pill stops where it lands with no overshoot.
const SLIDE = { duration: 280, easing: Easing.bezier(0.22, 1, 0.36, 1) };
const FADE = { duration: 180, easing: Easing.bezier(0.22, 1, 0.36, 1) };
const INK = { duration: 160, easing: Easing.bezier(0.22, 1, 0.36, 1) };

type LineIconProps = { size: number; color: ColorValue; children: ReactNode };

function LineIcon({ size, color, children }: LineIconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <G fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
        {children}
      </G>
    </Svg>
  );
}

type PillProps = {
  index: number;
  /** One tab's width; 0 until the bar has been measured. */
  slotWidth: number;
  /** Form check is open, and its raised button is what shows that. */
  hidden: boolean;
};

/** The one soft pill behind the open tab. It slides under the raised button, which draws on top. */
function Pill({ index, slotWidth, hidden }: PillProps) {
  const reduceMotion = useReducedMotion();
  const lastIndex = useRef(index);
  const x = useSharedValue(0);
  const opacity = useSharedValue(hidden ? 0 : 1);

  useEffect(() => {
    if (!slotWidth) return;
    const to = slotWidth * index + TAB_GAP;
    const moved = lastIndex.current !== index;
    lastIndex.current = index;
    x.set(moved && !reduceMotion ? withTiming(to, SLIDE) : to);
  }, [index, slotWidth, reduceMotion, x]);

  useEffect(() => {
    const to = hidden ? 0 : 1;
    opacity.set(reduceMotion ? to : withTiming(to, FADE));
  }, [hidden, reduceMotion, opacity]);

  const pillStyle = useAnimatedStyle(() => ({
    opacity: opacity.get(),
    transform: [{ translateX: x.get() }],
  }));

  if (!slotWidth) return null;
  return (
    <Animated.View
      pointerEvents="none"
      style={[styles.pill, { width: slotWidth - TAB_GAP * 2 }, pillStyle]}
    />
  );
}

type TabProps = {
  label: string;
  path: string;
  focused: boolean;
  onPress: () => void;
  onLongPress: () => void;
};

function Tab({ label, path, focused, onPress, onLongPress }: TabProps) {
  const reduceMotion = useReducedMotion();
  const open = useSharedValue(focused ? 1 : 0);

  useEffect(() => {
    const to = focused ? 1 : 0;
    open.set(reduceMotion ? to : withTiming(to, INK));
  }, [focused, reduceMotion, open]);

  const openIconStyle = useAnimatedStyle(() => ({ opacity: open.get() }));
  const closedIconStyle = useAnimatedStyle(() => ({ opacity: 1 - open.get() }));
  const labelStyle = useAnimatedStyle(() => ({
    color: interpolateColor(open.get(), [0, 1], [colors.textMuted, colors.primary]),
  }));

  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityLabel={label}
      accessibilityState={{ selected: focused }}
      onPress={onPress}
      onLongPress={onLongPress}
      style={styles.tab}>
      <View style={styles.icon}>
        <Animated.View style={[StyleSheet.absoluteFill, closedIconStyle]}>
          <LineIcon size={24} color={colors.textMuted}>
            <Path d={path} />
          </LineIcon>
        </Animated.View>
        <Animated.View style={[StyleSheet.absoluteFill, openIconStyle]}>
          <LineIcon size={24} color={colors.primary}>
            <Path d={path} />
          </LineIcon>
        </Animated.View>
      </View>
      <Animated.Text numberOfLines={1} style={[styles.label, labelStyle]}>
        {label}
      </Animated.Text>
    </Pressable>
  );
}

type FormCheckTabProps = Pick<TabProps, 'label' | 'focused' | 'onPress' | 'onLongPress'>;

// Form check is the main feature, so it's a raised camera button in the middle.
function FormCheckTab({ label, focused, onPress, onLongPress }: FormCheckTabProps) {
  return (
    <View style={styles.formCheckSlot}>
      <Pressable
        accessibilityRole="tab"
        accessibilityLabel={label}
        accessibilityState={{ selected: focused }}
        onPress={onPress}
        onLongPress={onLongPress}
        style={styles.formCheck}>
        <LineIcon size={26} color={colors.onPrimary}>
          <Path d="M4 8h3l2-3h6l2 3h3v11H4z" />
          <Circle cx={12} cy={13} r={3.5} />
        </LineIcon>
      </Pressable>
    </View>
  );
}

/**
 * Pages inside a tab that keep their own button pinned at the bottom (Save, Log). The tab bar
 * steps aside there, so the two never stack and the camera button doesn't sit on the button.
 */
const OWN_BOTTOM: Record<string, string[]> = {
  food: ['goal', 'details', 'recipe/[id]'],
  'form-check': ['[move]', 'session/[move]', 'summary/[move]', 'guide/[move]'],
};

/** Whether the page showing in the open tab is one that hides the tab bar. */
export function hidesTabBar(state: TabBarProps['state']) {
  const tab = state.routes[state.index];
  const pages = tab?.state?.routes;
  if (!tab || !pages?.length) return false;
  const showing = pages[tab.state?.index ?? pages.length - 1];
  return OWN_BOTTOM[tab.name]?.includes(showing.name) ?? false;
}

/** The bottom bar. One pill slides between the tabs, so the open tab never just blinks over. */
export function TabBar({ state, descriptors, navigation, insets }: TabBarProps) {
  const [slotWidth, setSlotWidth] = useState(0);
  if (hidesTabBar(state)) return null;

  return (
    <View>
      {/* A workout in progress, minimised: one tap back to it. */}
      <LiveBar />
      <View
        style={[
          styles.bar,
          { height: BAR_HEIGHT + insets.bottom, paddingBottom: insets.bottom + 6 },
        ]}>
        <View
          accessibilityRole="tablist"
          style={styles.row}
          onLayout={(event) => setSlotWidth(event.nativeEvent.layout.width / state.routes.length)}>
          <Pill
            index={state.index}
            slotWidth={slotWidth}
            hidden={state.routes[state.index].name === FORM_CHECK}
          />
          {state.routes.map((route, index) => {
            const focused = index === state.index;
            const props = {
              label: descriptors[route.key].options.title ?? route.name,
              focused,
              onPress: () => {
                const event = navigation.emit({
                  type: 'tabPress',
                  target: route.key,
                  canPreventDefault: true,
                });
                if (!focused && !event.defaultPrevented) {
                  navigation.navigate(route.name, route.params);
                }
              },
              onLongPress: () => {
                navigation.emit({ type: 'tabLongPress', target: route.key });
              },
            };
            return route.name === FORM_CHECK ? (
              <FormCheckTab key={route.key} {...props} />
            ) : (
              <Tab key={route.key} path={ICONS[route.name]} {...props} />
            );
          })}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    paddingTop: 6,
    borderTopWidth: 2,
    borderTopColor: colors.border,
    backgroundColor: colors.surface,
  },
  row: {
    flex: 1,
    flexDirection: 'row',
  },
  pill: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    borderRadius: 16,
    backgroundColor: tabColors.active,
  },
  tab: {
    flex: 1,
    marginHorizontal: TAB_GAP,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  icon: {
    width: 24,
    height: 24,
  },
  label: {
    fontFamily: fonts.bodyExtraBold,
    fontSize: 11,
  },
  // The same margin as a tab, so all five slots come out equal and the pill lines up.
  formCheckSlot: {
    flex: 1,
    marginHorizontal: TAB_GAP,
    alignItems: 'center',
  },
  // Rises above the bar, and draws over the pill as it slides past.
  formCheck: {
    width: 54,
    height: 54,
    borderRadius: 18,
    marginTop: -18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: tabColors.formCheck,
    boxShadow: '0 6px 16px rgba(255, 146, 84, 0.4)',
  },
});
