/*
 * A plate spinning like a coin, drawn in 2.5D. React Native can't stack views in 3D, so a turn
 * is faked: the face narrows with |cos θ|, the edge widens with |sin θ|, and past a quarter turn
 * the back comes round. The coin is drawn as a back disc and a band (the edge) behind the face.
 */

export type CoinFrame = {
  /** How wide the face is, from 1 (face on) to 0 (edge on). */
  faceScale: number;
  /** The back is towards you. */
  back: boolean;
  /** How wide the edge shows, from 0 (face on) to the coin's thickness (edge on). */
  depth: number;
  /** Which side of the face the edge shows on: 1 right, -1 left. */
  side: 1 | -1;
};

/** The coin at `angle` degrees round its upright axis, for a coin `thickness` thick. */
export function coinFrame(angle: number, thickness: number): CoinFrame {
  'worklet';
  const radians = (angle * Math.PI) / 180;
  const cos = Math.cos(radians);
  const sin = Math.sin(radians);
  return {
    faceScale: Math.abs(cos),
    back: cos < 0,
    depth: thickness * Math.abs(sin),
    side: sin * cos >= 0 ? 1 : -1,
  };
}

/**
 * The timing steps through a set of keyframes: each step's target and how long it takes. A step
 * with no easing leaves the key out entirely, because Reanimated copies every key over its
 * defaults and an `easing: undefined` would throw on the UI thread.
 */
export function timingSteps<E>(values: number[], times: number[], easings?: E[]) {
  return values.slice(1).map((value, index) => {
    const easing = easings?.[index];
    const duration = times[index + 1] - times[index];
    return { value, config: easing === undefined ? { duration } : { duration, easing } };
  });
}
