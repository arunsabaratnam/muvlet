import { Fragment, type ReactNode } from 'react';
import { useWindowDimensions } from 'react-native';

/**
 * Puts its children on screen afresh when the phone's text size changes. Text already laid out
 * keeps its old line heights and widths when the size changes under it, so it clips until it's
 * drawn again; anything kept in the children's own state starts over.
 */
export function RemountOnTextSize({ children }: { children: ReactNode }) {
  const { fontScale } = useWindowDimensions();
  return <Fragment key={fontScale}>{children}</Fragment>;
}

/**
 * A stack's `screenLayout`: each screen redraws at a new text size while the stack keeps where
 * it is. Only for stacks of screens: around a navigator it would reset that navigator.
 */
export function remountOnTextSize({ children }: { children: ReactNode }) {
  return <RemountOnTextSize>{children}</RemountOnTextSize>;
}
