import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import { Button, Sheet } from '@/components/ui';
import { colors, fonts } from '@/constants/theme';

import type { Tint } from './controls';

/* A bottom sheet with a scroll wheel, for picking one value from a long list in one flick. */

/** Height of one row on the wheel. */
export const WHEEL_ROW = 48;
// Rows showing at once; the middle one is the pick.
const VISIBLE = 5;
// Rows either side of the value drawn on the first frame.
const NEAR = 10;

type SheetProps = {
  title: string;
  /** What the wheel picks, for screen readers, e.g. "Weight". */
  label: string;
  options: string[];
  index: number;
  tint: Tint;
  /** Shown beside the title, e.g. a units switch. */
  header?: ReactNode;
  onChange: (index: number) => void;
  onClose: () => void;
};

export function WheelSheet({
  visible,
  title,
  label,
  options,
  index,
  tint,
  header,
  onChange,
  onClose,
}: SheetProps & { visible: boolean }) {
  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      header={
        <View style={styles.header}>
          <Text accessibilityRole="header" style={styles.title}>
            {title}
          </Text>
          {header}
        </View>
      }>
      <Wheel
        // A fresh wheel for each list (another picker, or the units switched), so it
        // starts on the current value.
        key={`${label}:${options[0]}`}
        label={label}
        options={options}
        index={index}
        tint={tint}
        onChange={onChange}
      />
      <Button title="Done" color={tint} onPress={onClose} />
    </Sheet>
  );
}

export function Wheel({
  label,
  options,
  index,
  tint,
  onChange,
  compact = false,
}: {
  label: string;
  options: string[];
  index: number;
  tint: Tint;
  onChange: (index: number) => void;
  compact?: boolean;
}) {
  const rowHeight = compact ? 32 : WHEEL_ROW;
  const visibleRows = compact ? 3 : VISIBLE;
  const pad = rowHeight * Math.floor(visibleRows / 2);
  const scroller = useRef<ScrollView>(null);
  // The row the wheel is resting on, so a pick from outside (a row tap, a screen
  // reader) scrolls it there, but one the wheel settled on itself doesn't.
  const resting = useRef(index);
  const placed = useRef(false);
  // The first frame draws only the rows around the value, so the sheet opens at once; the rest
  // fill in on the next frame. Spacers keep the full height, so nothing moves.
  const [allRows, setAllRows] = useState(false);
  useEffect(() => {
    const frame = requestAnimationFrame(() => setAllRows(true));
    return () => cancelAnimationFrame(frame);
  }, []);
  const first = allRows ? 0 : Math.max(0, index - NEAR);
  const last = allRows ? options.length : Math.min(options.length, index + NEAR + 1);

  useEffect(() => {
    if (index === resting.current) return;
    resting.current = index;
    scroller.current?.scrollTo({ y: index * rowHeight, animated: true });
  }, [index, rowHeight]);

  const settle = (y: number) => {
    const next = Math.min(options.length - 1, Math.max(0, Math.round(y / rowHeight)));
    resting.current = next;
    if (next !== index) onChange(next);
  };

  // A flick is picked once it stops; a slow drag when it's let go.
  const onMomentumScrollEnd = (event: NativeSyntheticEvent<NativeScrollEvent>) =>
    settle(event.nativeEvent.contentOffset.y);
  const onScrollEndDrag = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (Math.abs(event.nativeEvent.velocity?.y ?? 0) < 0.05) {
      settle(event.nativeEvent.contentOffset.y);
    }
  };

  const step = (by: number) => {
    const next = index + by;
    if (next >= 0 && next < options.length) onChange(next);
  };

  return (
    <View
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={label}
      accessibilityValue={{ text: options[index] }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={(event) => step(event.nativeEvent.actionName === 'increment' ? 1 : -1)}
      style={{ height: rowHeight * visibleRows }}>
      <View
        pointerEvents="none"
        style={[styles.band, { top: pad, height: rowHeight, backgroundColor: tint.wash, borderColor: tint.ink }]}
      />
      {/* A plain scroller with every row, and nothing that runs while it moves, so it glides. */}
      <ScrollView
        ref={scroller}
        nestedScrollEnabled
        testID="wheel"
        contentOffset={{ x: 0, y: index * rowHeight }}
        // In case contentOffset is ignored (some Android versions), place it once it's laid out.
        onContentSizeChange={() => {
          if (placed.current) return;
          placed.current = true;
          scroller.current?.scrollTo({ y: resting.current * rowHeight, animated: false });
        }}
        contentContainerStyle={{ paddingVertical: pad }}
        snapToInterval={rowHeight}
        decelerationRate="normal"
        showsVerticalScrollIndicator={false}
        onMomentumScrollEnd={onMomentumScrollEnd}
        onScrollEndDrag={onScrollEndDrag}>
        {/* One touchable for every row: a tap jumps to the row under the finger. */}
        <Pressable
          testID="wheel-rows"
          onPress={(event) => {
            const row = Math.floor(event.nativeEvent.locationY / rowHeight);
            if (row >= 0 && row < options.length && row !== index) onChange(row);
          }}>
          <View style={{ height: first * rowHeight }} />
          {options.slice(first, last).map((option) => (
            <Text key={option} numberOfLines={1} style={[styles.row, { height: rowHeight, lineHeight: rowHeight }, compact && styles.compactRow]}>
              {option}
            </Text>
          ))}
          <View style={{ height: (options.length - last) * rowHeight }} />
        </Pressable>
      </ScrollView>
      <Fade edge="top" name={label} height={pad} />
      <Fade edge="bottom" name={label} height={pad} />
    </View>
  );
}

/** Fades the rows out towards the top or bottom edge of the wheel. */
function Fade({ edge, name, height }: { edge: 'top' | 'bottom'; name: string; height: number }) {
  const id = `wheel-fade-${name.replace(/[^a-zA-Z0-9]/g, '-')}-${edge}`;
  return (
    <View pointerEvents="none" style={[styles.fade, edge === 'top' ? styles.top : styles.bottom, { height }]}>
      <Svg width="100%" height="100%">
        <Defs>
          <LinearGradient id={id} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={colors.surface} stopOpacity={edge === 'top' ? 1 : 0} />
            <Stop offset="1" stopColor={colors.surface} stopOpacity={edge === 'top' ? 0 : 1} />
          </LinearGradient>
        </Defs>
        <Rect width="100%" height="100%" fill={`url(#${id})`} />
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    minHeight: 44,
  },
  title: {
    fontFamily: fonts.heading,
    fontSize: 24,
    color: colors.text,
  },
  band: {
    position: 'absolute',
    left: 0,
    right: 0,
    borderRadius: 14,
    borderWidth: 2,
  },
  fade: {
    position: 'absolute',
    left: 0,
    right: 0,
  },
  top: {
    top: 0,
  },
  bottom: {
    bottom: 0,
  },
  row: {
    textAlign: 'center',
    textAlignVertical: 'center',
    fontFamily: fonts.headingHeavy,
    fontSize: 26,
    fontVariant: ['tabular-nums'],
    color: colors.text,
  },
  compactRow: { fontSize: 20 },
});
