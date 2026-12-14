/**
 * Design tokens. Use these instead of hard-coded colours, fonts or sizes.
 * Light theme only for now (app.json sets userInterfaceStyle: "light").
 */

/** How far text may grow with the phone's text size, so layouts still fit. */
export const MAX_TEXT_GROWTH = 1.4;

export const colors = {
  primary: '#3F6DF3',
  primaryPressed: '#2E55C9',
  onPrimary: '#FFFFFF',
  accent: '#FFB020',
  background: '#F3F6FA',
  surface: '#FFFFFF',
  surfaceMuted: '#EEF2F7',
  text: '#1E2A3A',
  textMuted: '#667487',
  textFaint: '#AEB5C3',
  /** Muted text that stays readable on the grey page background. */
  textSoft: '#56627A',
  border: '#E0E6EE',
  disabled: '#E5E8EF',
  disabledEdge: '#D5DAE4',
  success: '#2FAE6B',
  warning: '#F2BF3A',
  danger: '#E5484D',
} as const;

/**
 * Each coach's colours: `wash` is the splash background and the tint behind picked answers,
 * `ink` its text and buttons, `shade` the darker edge under its buttons, and `text` small text
 * that stays readable on its wash.
 */
export const coachColors = {
  rex: { wash: '#E4ECFF', ink: '#3F6FF0', shade: '#2C54C9', text: '#2C54C9' },
  axel: { wash: '#FFE9DA', ink: '#EE6A14', shade: '#C9560C', text: '#A9460A' },
  sage: { wash: '#D8F5EC', ink: '#16A383', shade: '#0F8269', text: '#0B6B56' },
  luna: { wash: '#ECE6FF', ink: '#7A5CE6', shade: '#5E42C7', text: '#5E42C7' },
} as const;

/** A coach's answer that sends you to a professional: the warm box with when to get help. */
export const stopColors = {
  wash: '#FFF4E5',
  ink: '#4A2A00',
} as const;

/** The level card's badge and progress bar; `glass` is the badge and bar on the purple card. */
export const levelColors = {
  fill: '#7A5CE6',
  shade: '#5E42C7',
  track: 'rgba(122, 92, 230, 0.16)',
  glass: 'rgba(255, 255, 255, 0.25)',
} as const;

/** Today's tiles: the protein ring, and the planned and done days of the week streak. */
export const tileColors = {
  protein: '#FF9254',
  week: '#FF9254',
} as const;

/**
 * The sky at the top of Today, one set per time of day: `sky`, `far` and `near` hills, the
 * sun (or moon), and `ink` / `inkSoft` for the greeting written on it.
 */
export const skyColors = {
  morning: {
    sky: '#DCEFFF',
    far: '#B9E4C6',
    near: '#93D5AB',
    sun: '#FFC94D',
    ink: '#234E7D',
    inkSoft: '#4F77A3',
  },
  day: {
    sky: '#CFE7FF',
    far: '#AEDFBD',
    near: '#82CC9C',
    sun: '#FFC23D',
    ink: '#234E7D',
    inkSoft: '#4F77A3',
  },
  sunset: {
    sky: '#FFE4D4',
    far: '#D7DDB0',
    near: '#AFCF9C',
    sun: '#FF9F68',
    ink: '#7A3E2C',
    inkSoft: '#9E604C',
  },
  night: {
    sky: '#2B3668',
    far: '#38497F',
    // Lighter than the sky, so the hills step towards the page below them.
    near: '#44558E',
    sun: '#FFE7A3',
    ink: '#FFFFFF',
    inkSoft: 'rgba(255, 255, 255, 0.74)',
  },
} as const;

/**
 * Each weight is its own font family: Android ignores `fontWeight` for custom fonts.
 * Names must match the fonts loaded in src/app/_layout.tsx.
 */
export const fonts = {
  heading: 'BricolageGrotesque_700Bold',
  headingHeavy: 'BricolageGrotesque_800ExtraBold',
  body: 'Figtree_400Regular',
  bodyMedium: 'Figtree_500Medium',
  bodySemiBold: 'Figtree_600SemiBold',
  bodyBold: 'Figtree_700Bold',
  bodyExtraBold: 'Figtree_800ExtraBold',
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
} as const;

export const radius = {
  sm: 8,
  md: 14,
  lg: 20,
  button: 18,
  pill: 999,
} as const;

/** The bottom bar: the tint behind the open tab, and the raised Form check button. */
export const tabColors = {
  active: 'rgba(63, 109, 243, 0.12)',
  formCheck: '#FF9254',
} as const;

/**
 * Progress: each kind of workout keeps one colour in the 16-week grid and its key, `empty`
 * is a day with nothing and `ahead` a day still to come this week.
 */
export const workoutColors = {
  push: '#3F6DF3',
  pull: '#F2711F',
  legs: '#14A07F',
  upper: '#993322',
  full: '#335588',
  stretch: '#CDBDFB',
  empty: '#EEF1F6',
  ahead: '#F7F9FC',
} as const;

/** The workout logger: a ticked set's row, and the set kinds' letters. */
export const logColors = {
  doneRow: '#E3F6EC',
  doneEdge: '#1F8A52',
  warmup: '#A9460A',
  drop: '#5E42C7',
  failure: '#C4373C',
} as const;

/** The key chip behind each workout's name: `wash` behind, `ink` for the text. */
export const workoutChipColors = {
  push: { wash: '#E3EAFF', ink: '#2C54C9' },
  pull: { wash: '#FFE8D8', ink: '#A9460A' },
  legs: { wash: '#DDF5EC', ink: '#0B6B56' },
  upper: { wash: '#F7E4DF', ink: '#86301F' },
  full: { wash: '#E2E8F2', ink: '#2C4A78' },
  stretch: { wash: '#F1ECFF', ink: '#5E42C7' },
} as const;

/**
 * The barbell's plates by metal, heaviest first. Metals keep the plates clear of the colours
 * already used for buttons, PRs and warnings.
 */
export const plateColors = {
  iron: '#2F3747',
  steel: '#74829B',
  bronze: '#D08A4A',
  gold: '#F0C24E',
  /** Writing on a gold plate, where white wouldn't show. */
  goldInk: '#5C4300',
  bar: '#AEB5C3',
  collar: '#667487',
  end: '#9AA4B4',
} as const;

/**
 * Badges are weight plates seen face on. An earned plate has its metal's `face`, a darker
 * `shade` ledge, a raised `rim` and the number stamped in `ink`; a locked one is a grey outline.
 * `halo` is the soft circle behind a badge as it's earned.
 */
export const badgeColors = {
  iron: { face: '#2F3747', shade: '#1A202B', rim: '#232A37', ink: '#FFFFFF' },
  steel: { face: '#74829B', shade: '#56637A', rim: '#62708A', ink: '#FFFFFF' },
  bronze: { face: '#D08A4A', shade: '#A86A33', rim: '#B8763C', ink: '#FFFFFF' },
  gold: { face: '#F0C24E', shade: '#C99A22', rim: '#DDAE36', ink: '#5C4300' },
  locked: {
    face: '#FFFFFF',
    shade: '#E5E8EF',
    rim: '#EEF1F6',
    edge: '#D5DAE4',
    hole: '#F7F9FC',
    ink: '#AEB5C3',
  },
  hole: '#FFFFFF',
  holeEdge: 'rgba(0, 0, 0, 0.22)',
  shine: 'rgba(255, 255, 255, 0.35)',
  halo: { iron: '#E6E9EF', steel: '#E8ECF3', bronze: '#FBEBDD', gold: '#FDF3D0' },
} as const;

/** PRs: the green arrow and its chip. */
export const prColors = {
  ink: '#1F8F55',
  wash: '#E3F5EC',
} as const;
