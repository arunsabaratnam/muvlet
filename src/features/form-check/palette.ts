/** One-off colours for Form check that the shared theme doesn't have. */
export const formCheckColors = {
  adjust: { wash: '#FFF0C5', ink: '#684700' },
  good: { wash: '#D8F5EC', ink: '#0B6B56' },
  tracking: '#2FAE6B',
  /** Secondary text on the dark live screens. */
  onDarkSoft: 'rgba(255, 255, 255, 0.78)',
  /** Labels and small print on the dark live screens. */
  onDarkHint: 'rgba(255, 255, 255, 0.7)',
  /** The goal beside the live count. */
  onDarkDim: 'rgba(255, 255, 255, 0.6)',
  /** Done goal dashes while counting is paused. */
  onDarkDone: 'rgba(255, 255, 255, 0.55)',
  /** The Pause button's outline. */
  onDarkLine: 'rgba(255, 255, 255, 0.35)',
  /** Goal dashes still to do. */
  onDarkTrack: 'rgba(255, 255, 255, 0.2)',
  /** The status pill, the range bar's track and the dashes still to do while paused. */
  onDarkGlass: 'rgba(255, 255, 255, 0.14)',
  /** The rows on Everything OK?. */
  onDarkRow: 'rgba(255, 255, 255, 0.1)',
  /** The edge of the warm Something hurts button. */
  stopEdge: 'rgba(74, 42, 0, 0.25)',
  dont: '#B3261E',
  /** The Core kind chip; the other kinds use `workoutChipColors`. */
  /** The light step of the How to do it tempo bar (the hold). */
  tempoLight: '#A9BFF9',
  core: { wash: '#F1ECFF', ink: '#5E42C7' },
} as const;
