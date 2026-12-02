// POTKO design tokens.
// Screens never hardcode a colour, radius or font: they read everything from useTheme().
//
// The look: an espresso bar at the top and at the bottom of every page, white blocks on a warm white
// page between them, one orange button with dark words, and colour used for meaning only. Green is
// ready or done, amber is the kitchen or waiting, red is trouble, espresso is what is chosen.

const light = {
  // the brand
  primary: '#F47C48',
  primaryPressed: '#E66B35',
  primaryTint: '#FFEBE2',
  orangeInk: '#B9430C', // orange words: dark enough to read on white and on peach
  accent: '#E2570F', // orange line icons
  onPrimary: '#231711', // words on orange
  // meaning
  success: '#19794A',
  successPressed: '#126239',
  successTint: '#E2F2E9',
  successText: '#19794A',
  online: '#2FA768',
  warning: '#E0A020',
  warningTint: '#FBE6B4',
  warningSoft: '#FDF4DE',
  warningText: '#835400',
  error: '#BD2F28',
  errorPressed: '#9E241E',
  errorTint: '#FCE9E7',
  errorText: '#BD2F28',
  onSolid: '#FFFFFF', // words on green, red and ink
  onError: '#FFFFFF',
  // text
  text: '#231711',
  textSecondary: '#665A52',
  hint: '#70645C',
  off: '#BBB1A9',
  // surfaces
  background: '#FBF8F6',
  card: '#FFFFFF',
  fill: '#F4EFEB',
  fill2: '#E9E2DC',
  line: '#EFE9E4',
  ink: '#38251C',
  onInk: '#FFFFFF',
  chair: '#DBD2CA',
  bar: '#E0622C',
  knob: '#FFFFFF',
  scrim: 'rgba(29, 20, 14, 0.46)',
  toast: '#38251C',
  onToast: '#FFFFFF',
  toastAction: '#FFB08C',
  toastError: '#FFA79E',
  toastSuccess: '#7FD8A8',
  shadow: 'rgba(45, 30, 18, 0.16)',
  shadowNear: 'rgba(45, 30, 18, 0.10)',
  lift: 'rgba(56, 37, 28, 0.06)',
  liftNear: 'rgba(56, 37, 28, 0.06)',
  // the bar at the top of every page and the tabs at the bottom: espresso brown
  head: '#38251C',
  headText: '#FFFFFF',
  headSoft: '#DCCFC7', // quiet words on it
  headPill: '#4B362B', // the breadcrumbs
  headLine: '#6E594D', // the fine line beside the logo
  headAccent: '#FF9A63', // a link
  headPeach: '#FFDCCB',
  headOn: '#7E3D1D', // the open tab
  headOnLine: '#A4532C',
  headOnline: '#3CC97E',
  tabGreen: '#1C7F4C',
  tabRed: '#D2382F',
  dockShadow: 'rgba(56, 37, 28, 0.10)',
  headOffline: '#FF8A80',
  // the same roles under the names older code uses
  border: '#EFE9E4',
  pressed: '#F4EFEB',
  disabled: '#BBB1A9',
};

const dark = {
  ...light,
  primary: '#FF8A57',
  primaryPressed: '#F27A45',
  primaryTint: '#3A2418',
  orangeInk: '#FFA27A',
  accent: '#FF8A57',
  success: '#1F8152',
  successPressed: '#186843',
  successTint: '#17322A',
  successText: '#4DB884',
  online: '#4DB884',
  warning: '#E8B23A',
  warningTint: '#4A3A14',
  warningSoft: '#2E2611',
  warningText: '#F0C469',
  error: '#F08078',
  errorPressed: '#DB6A62',
  errorTint: '#3B1D1B',
  errorText: '#F08078',
  onError: '#2A0E0C',
  text: '#F6F0EB',
  textSecondary: '#B8ABA2',
  hint: '#A79A91',
  off: '#5F554E',
  background: '#15100E',
  card: '#211A16',
  fill: '#2D2520',
  fill2: '#3A302A',
  line: '#302823',
  ink: '#F6F0EB',
  onInk: '#211A16',
  chair: '#40362F',
  bar: '#FF8A57',
  scrim: 'rgba(0, 0, 0, 0.62)',
  toast: '#3A302A',
  shadow: 'rgba(0, 0, 0, 0.5)',
  shadowNear: 'rgba(0, 0, 0, 0.3)',
  head: '#2E1E16',
  headPill: '#422E24',
  headLine: '#624D41',
  headOn: '#7A3B1D',
  dockShadow: 'rgba(0, 0, 0, 0.5)',
  border: '#302823',
  pressed: '#2D2520',
  disabled: '#5F554E',
};

// Same roles, pushed to strong contrast: black words, black outlines, darker meaning colours.
const contrast = {
  ...light,
  primaryTint: '#FFE4D6',
  orangeInk: '#8F3209',
  accent: '#8F3209',
  onPrimary: '#000000',
  success: '#0B6B3A',
  successPressed: '#084F2B',
  successTint: '#DDF5E8',
  successText: '#0B6B3A',
  online: '#0B6B3A',
  warning: '#B27A00',
  warningTint: '#FFE39A',
  warningSoft: '#FFEFC7',
  warningText: '#5E3B00',
  error: '#A31212',
  errorPressed: '#7F0C0C',
  errorTint: '#FFE0E0',
  errorText: '#A31212',
  text: '#000000',
  textSecondary: '#1F2933',
  hint: '#333333',
  off: '#000000',
  background: '#FFFFFF',
  card: '#FFFFFF',
  fill: '#F0F0F0',
  fill2: '#D0D0D0',
  line: '#6B6B6B',
  ink: '#000000',
  chair: '#8A8A8A',
  bar: '#8F3209',
  scrim: 'rgba(0, 0, 0, 0.7)',
  toast: '#000000',
  shadow: 'rgba(0, 0, 0, 0)',
  shadowNear: 'rgba(0, 0, 0, 0)',
  head: '#000000',
  headSoft: '#FFFFFF',
  headPill: '#2B2B2B',
  headLine: '#FFFFFF',
  headAccent: '#FFB48F',
  headPeach: '#FFFFFF',
  headOn: '#8F3209',
  headOnLine: '#FFFFFF',
  border: '#000000',
  pressed: '#F0F0F0',
  disabled: '#6B7280',
};

export const palettes = { light, dark, contrast };

// The colours of the little drawings (a laid table, a bag, a car). The same in every theme.
export const art = { plate: '#FFF4E6', rim: '#F3DCC4', bowl: '#FFFFFF', curry: '#C9662B', leaf: '#5D9F57', yolk: '#F6B73C', peach: '#FFB08C', ink: '#231711' };

// Inter is loaded one file per weight, so weight is chosen by family name.
export const fonts = {
  400: 'Inter_400Regular',
  500: 'Inter_500Medium',
  600: 'Inter_600SemiBold',
  700: 'Inter_700Bold',
  italic: 'Inter_400Regular_Italic',
};

export const fontScales = { S: 0.9, M: 1, L: 1.15 };

// The six text sizes of the app, at font size M: [size, line height, letter spacing in em].
// Anything else asked for is drawn in the nearest of these.
export const TYPE = [
  [13, 18, 0],
  [15, 22, 0],
  [17, 24, -0.011],
  [22, 28, -0.02],
  [30, 36, -0.025],
  [46, 52, -0.035],
];
export const typeScale = { display: 30, title: 22, item: 17, body: 15, label: 13, small: 13 };

// Layout density: padding, gaps, the height of fields, buttons and rows, and grid columns on a phone.
// Nothing that can be touched goes below the 44 px floor.
export const densities = {
  compact: { pad: 14, gap: 10, control: 48, button: 52, row: 56, columns: 4 },
  medium: { pad: 16, gap: 12, control: 52, button: 56, row: 64, columns: 3 },
  large: { pad: 20, gap: 16, control: 60, button: 64, row: 72, columns: 2 },
};

export const radius = { card: 16, control: 14, button: 14, small: 12, tile: 12, big: 20, hero: 24, sheet: 24, pill: 999 };
export const space = { screen: 16, text: 20 };
export const breakpoints = { tablet: 768, desktop: 1024 };
