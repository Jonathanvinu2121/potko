// POTKO design tokens.
// Screens never hardcode a colour, radius or font: they read everything from useTheme().
//
// The look, "Saffron × Graphite" (the POTKO Restaurant POS design, December 2026): a graphite bar at
// the top and at the bottom of every page, white cards with a fine grey edge on a cool white page
// between them, saffron for the one main action with white words on it, and colour used for meaning
// only. Green is ready or done, blue is sent to the kitchen, amber is free or waiting, red is trouble,
// graphite is what is chosen.

const light = {
  // the brand: saffron
  primary: '#F4661B',
  primaryPressed: '#DC5714',
  primaryTint: '#FFEDE2', // peach: a chosen card, a table's tile, "Not sent yet"
  primaryLine: '#FFD3BA', // the edge of a peach card
  primarySoft: '#FFD8C2', // a tile on a peach card
  primaryWash: '#FFF8F3', // a dish that is already in the order
  primaryEdge: '#FFC29F', // the ring of a code chip
  primaryRing: '#FF8A4C', // the edge of a dish that is in the order
  primaryRule: '#F6C3A5', // the fine rule on the big table of joined tables
  primaryGlow: 'rgba(244, 102, 27, 0.15)', // under that table
  primaryHalo: 'rgba(244, 102, 27, 0.16)', // round a table that is chosen on the plan
  chosenTint: '#FFF5EE', // the card of that table
  moveTile: '#2E2E34', // the table that is moved, or joined to, on its ink card
  moveChair: '#52525B',
  dashed: '#D4D4DA', // a dashed edge: Add more items, +3 more
  orangeInk: '#C94E0D', // orange words: dark enough to read on white and on peach
  accent: '#F4661B', // orange line icons
  onPrimary: '#FFFFFF', // words on orange
  // meaning
  success: '#1F9D55',
  successPressed: '#198748',
  successTint: '#E7F6EC',
  successWash: '#F3FAF5', // a ticked row (a dish to be served)
  successLine: '#A8DDB9',
  successText: '#157F3D',
  online: '#34B36A',
  info: '#2B6CB0', // sent to the kitchen
  infoTint: '#E4EEF9',
  warning: '#EBC25A',
  warningTint: '#FDF3DC',
  warningLine: '#F3DFA8',
  warningSoft: '#FFF9EB',
  warningText: '#8A6100',
  // the kitchen's tickets (the Chef boards): a dish made, a ticket just in, a ticket waiting a while
  made: '#1F7A4C', // a dish ticked ready, "Picked up", a dish on the menu
  madeTint: '#E8F4EC', // a finished ticket's tile; a ticket that has only just come in
  amberTint: '#FFEFD6', // a ticket waiting a while; waiting for pickup
  amberText: '#8A4B00',
  newTint: '#EAF1F9', // "New · waiting for you"
  switchOff: '#A1A1AA', // the track of a switch that is off (on: made)
  // The kitchen TV: the Late chip on the dark bar, the header of a ticket waiting 10 minutes and more,
  // big orange counts (2×, 11 Butter Naan) and the marks of the stations (by their place in the list).
  alarmHead: '#4A1D1D',
  alarmHeadText: '#FCA5A5',
  alarmHeadDot: '#F87171',
  amberSolid: '#F5B544',
  onAmber: '#3D2A00',
  countInk: '#E2550F',
  station1: '#F4661B',
  station2: '#D97706',
  station3: '#0D9488',
  station4: '#3B82F6',
  lateHead: '#D93B3B', // a late ticket's header on the kitchen TV (white words 4.5:1)
  allergyFill: '#B42318', // the allergy line on a kitchen TV ticket (white words 6.6:1), in every theme
  amberTitle: '#18181B', // the table's name on an amber kitchen TV ticket, in every theme
  error: '#D64541',
  errorPressed: '#BE3733',
  errorTint: '#FDECEA',
  errorLine: '#F3C7C3',
  errorText: '#B42318',
  onSolid: '#FFFFFF', // words on green, red and ink
  onError: '#FFFFFF',
  // text
  text: '#18181B',
  textMid: '#3B3B42', // the words of a choice that is not chosen
  textSecondary: '#62626B',
  hint: '#71717A',
  quiet: '#A1A1AA', // a mark that says nothing yet, on a light surface: a dot, an empty tick box
  quietLine: '#8B8B94', // the line under "All" in a row of filters
  off: '#C4C4CC',
  // surfaces
  background: '#F7F7F8',
  panel: '#F3F3F6', // the page of a waiter's tablet, in its graphite frame
  inset: '#FAFAFB', // a card, or the floor, on a white panel of the tablet
  insetLine: '#E9E9EC',
  card: '#FFFFFF',
  cardLine: '#E6E6EA', // the fine edge of every card, field and sheet
  fill: '#F1F1F3',
  fill2: '#E6E6EA',
  track: '#EDEDF0', // the grey groove behind a segmented choice
  line: '#EEEEF1', // between rows
  ink: '#18181B',
  onInk: '#FFFFFF',
  note: '#F5EEE9', // what the guest asked for: Extra Butter, Less spicy
  onNote: '#5C4A41',
  rule: '#DEDEE3', // a short upright line between two parts of a row
  rose: '#D93B3B', // delivery
  roseTint: '#FDEAEA',
  amber: '#E09A0B', // takeaway
  // The kinds of request a manager decides (cards and tab lines of Approvals): a cancelled dish in
  // rose, a voided one in plum. A discount is orange.
  cancelTint: '#FCE9EE',
  cancelInk: '#BA3452',
  cancelLine: '#D1435F',
  voidTint: '#F4EAF3',
  voidInk: '#7E3B76',
  voidLine: '#8E4585',
  amberInk: '#B07D00', // the word Free on a table
  cardWash: '#FFF4EC', // the warm corner of a menu category's card
  link: '#D4520E', // words that open something: Continue, View all
  seatOpen: '#FFC9AA', // a chair nobody sits on at a busy table
  floor: '#EFEFF2', // the floor under a plan of tables
  floorLine: '#E4E4E8',
  floorDot: '#CFCFD5',
  successHalo: 'rgba(29,122,74,0.12)', // the glow round a table whose food is ready
  chair: '#DCDCE1',
  bar: '#F4661B',
  barSoft: '#FBB48C', // the columns of a chart beside its tallest one
  barFaint: '#FFD3BA', // the third part of a whole
  barPast: '#A1A1AA', // the dashed line of the period before
  knob: '#FFFFFF',
  scrim: 'rgba(24, 24, 27, 0.48)',
  toast: '#18181B',
  onToast: '#FFFFFF',
  toastAction: '#FFA26B',
  toastError: '#FF8F85',
  toastSuccess: '#6FD69B',
  // drawn things that look the same on every page: the card machine, and the white paper of a QR code
  // (a phone reads dark on white only, so it stays so in the dark theme)
  device: '#18181B',
  deviceTop: '#2A2A30',
  deviceKey: '#34343A',
  deviceScreen: '#0F0F12',
  paper: '#FFFFFF',
  paperInk: '#18181B',
  shadow: 'rgba(24, 24, 27, 0.16)',
  shadowNear: 'rgba(24, 24, 27, 0.08)',
  lift: 'rgba(24, 24, 27, 0.04)',
  liftNear: 'rgba(24, 24, 27, 0)',
  // the bar at the top of every page and the tabs at the bottom: graphite
  head: '#18181B',
  headText: '#FFFFFF',
  headSoft: '#A1A1AA', // quiet words on it
  headPill: '#27272C', // the breadcrumbs
  headLine: '#34343A', // the fine line beside the logo
  headAccent: '#FFA26B', // a link
  headPeach: '#FFD3BA',
  headMuted: '#8B8B94', // the arrows between the steps of the trail
  onAvatar: '#18181B', // the initials on the round saffron badge of who is signed in
  headOn: '#F4661B', // the open tab
  headOnLine: '#F4661B',
  headOnline: '#34B36A',
  tabGreen: '#1F9D55',
  tabRed: '#D64541',
  countRed: '#B42318', // a count that needs somebody, on the desktop (white words 6.6:1)
  tabBlue: '#2B6CB0', // a number on a tab: new (the kitchen's new orders)
  dockShadow: 'rgba(24, 24, 27, 0.10)',
  headOffline: '#FF8A80',
  // the same roles under the names older code uses
  border: '#E6E6EA',
  pressed: '#F1F1F3',
  disabled: '#C4C4CC',
};

// The design's own dark theme: near-black page, graphite cards with a fine edge, the same saffron.
const dark = {
  ...light,
  primary: '#F4661B',
  primaryPressed: '#FF7A35',
  primaryTint: '#3A2216',
  primaryLine: '#7A3A1A',
  primarySoft: '#4A2A1A',
  primaryWash: '#2A1C15',
  primaryEdge: '#7A3A1A',
  primaryRing: '#C2541A',
  primaryRule: '#7A3A1A',
  primaryGlow: 'rgba(0, 0, 0, 0)',
  primaryHalo: 'rgba(244, 102, 27, 0.26)',
  chosenTint: '#2A1C15',
  moveTile: '#DCDCE1',
  moveChair: '#A1A1AA',
  dashed: '#45454D',
  orangeInk: '#FF9A5C',
  accent: '#FF8A4C',
  success: '#2DA866',
  successPressed: '#24915A',
  successTint: '#11291C',
  successWash: '#0F1F16',
  successLine: '#1E5A3A',
  successText: '#34C77B',
  online: '#34C77B',
  info: '#6AA6F0',
  infoTint: '#142339',
  warning: '#F0B259',
  warningTint: '#2E2312',
  warningLine: '#5A4520',
  warningSoft: '#241C0F',
  warningText: '#F0B259',
  made: '#2DA866',
  madeTint: '#11291C',
  amberTint: '#2E2312',
  amberText: '#F0B259',
  newTint: '#142339',
  switchOff: '#52525B',
  amberSolid: '#E0A33A',
  onAmber: '#2A1D00',
  countInk: '#FF8A4C',
  error: '#E5534B',
  errorPressed: '#CC4740',
  errorTint: '#3A1716',
  errorLine: '#6A2A26',
  errorText: '#FF6B5E',
  text: '#F4F4F5',
  textMid: '#D4D4D8',
  textSecondary: '#A1A1AA',
  hint: '#8B8B94',
  off: '#52525B',
  background: '#0E0E10',
  panel: '#0E0E10',
  inset: '#141417',
  insetLine: '#2C2C33',
  card: '#1C1C21',
  cardLine: '#2A2A31',
  fill: '#26262C',
  fill2: '#34343A',
  track: '#26262C',
  line: '#2A2A31',
  ink: '#F4F4F5',
  onInk: '#18181B',
  note: '#2E2520',
  onNote: '#E2CFC4',
  rule: '#34343A',
  rose: '#FF6B5E',
  roseTint: '#3A1716',
  amber: '#F0B259',
  amberInk: '#F0B259',
  cancelTint: '#3A1720',
  cancelInk: '#FF7A97',
  cancelLine: '#E2607C',
  voidTint: '#2E1A2C',
  voidInk: '#D79BCF',
  voidLine: '#B76AAD',
  cardWash: '#241812',
  link: '#FF9A5C',
  barSoft: '#A35A31',
  barFaint: '#6B4229',
  barPast: '#71717A',
  seatOpen: '#5A3220',
  floor: '#141417',
  floorLine: '#2A2A31',
  floorDot: '#34343A',
  successHalo: 'rgba(31,157,85,0.22)',
  chair: '#3A3A42',
  scrim: 'rgba(0, 0, 0, 0.62)',
  toast: '#26262C',
  device: '#34343A',
  deviceTop: '#4A4A52',
  deviceKey: '#5B5B64',
  deviceScreen: '#0B0B0D',
  shadow: 'rgba(0, 0, 0, 0.5)',
  shadowNear: 'rgba(0, 0, 0, 0.3)',
  lift: 'rgba(0, 0, 0, 0)',
  head: '#1A1A1E',
  headPill: '#26262C',
  headLine: '#34343A',
  headAccent: '#FF9A5C',
  dockShadow: 'rgba(0, 0, 0, 0.5)',
  border: '#2A2A31',
  pressed: '#26262C',
  disabled: '#52525B',
};

// Same roles, pushed to strong contrast: black words, black outlines, darker meaning colours, and
// black words on the saffron (6.8 : 1).
const contrast = {
  ...light,
  primaryTint: '#FFE4D6',
  primaryLine: '#000000',
  primaryEdge: '#000000',
  primaryRing: '#000000',
  primaryRule: '#000000',
  primaryGlow: 'rgba(0, 0, 0, 0)',
  primaryHalo: 'rgba(0, 0, 0, 0)',
  chosenTint: '#FFF1E8',
  moveTile: '#2B2B2B',
  moveChair: '#BDBDBD',
  dashed: '#000000',
  primaryWash: '#FFF1E8',
  orangeInk: '#8F3209',
  accent: '#8F3209',
  onPrimary: '#000000',
  success: '#0B6B3A',
  successPressed: '#084F2B',
  successTint: '#DDF5E8',
  successWash: '#EEFAF3',
  successLine: '#0B6B3A',
  successText: '#0B6B3A',
  online: '#0B6B3A',
  info: '#0B4A8F',
  infoTint: '#E0ECFA',
  warning: '#B27A00',
  warningTint: '#FFE39A',
  warningLine: '#5E3B00',
  warningSoft: '#FFEFC7',
  warningText: '#5E3B00',
  made: '#0B5D2E',
  madeTint: '#E8F4EC',
  amberTint: '#FFEFD6',
  amberText: '#5C3200',
  newTint: '#E0ECFA',
  switchOff: '#6B6B73',
  countInk: '#B23E00',
  onAmber: '#1F1500',
  lateHead: '#A31212',
  allergyFill: '#7A0C0C',
  error: '#A31212',
  tabRed: '#B3201C',
  tabGreen: '#0B6B3A',
  errorPressed: '#7F0C0C',
  errorTint: '#FFE0E0',
  errorLine: '#A31212',
  errorText: '#A31212',
  text: '#000000',
  textMid: '#000000',
  textSecondary: '#1F2933',
  hint: '#333333',
  quiet: '#333333',
  quietLine: '#333333',
  off: '#000000',
  background: '#FFFFFF',
  panel: '#FFFFFF',
  inset: '#FFFFFF',
  insetLine: '#000000',
  card: '#FFFFFF',
  cardLine: '#000000',
  fill: '#F0F0F0',
  fill2: '#D0D0D0',
  track: '#E4E4E4',
  line: '#6B6B6B',
  ink: '#000000',
  note: '#F0F0F0',
  onNote: '#000000',
  rule: '#000000',
  rose: '#A31212',
  roseTint: '#FFE0E0',
  amber: '#8A5A00',
  amberInk: '#6B4700',
  cancelTint: '#FFE0E8',
  cancelInk: '#8F1233',
  cancelLine: '#8F1233',
  voidTint: '#F6E3F3',
  voidInk: '#5E1E57',
  voidLine: '#5E1E57',
  cardWash: '#FFFFFF',
  link: '#8F3209',
  seatOpen: '#BDBDBD',
  floor: '#FFFFFF',
  floorLine: '#000000',
  floorDot: '#9A9A9A',
  successHalo: 'rgba(0,0,0,0)',
  chair: '#8A8A8A',
  bar: '#8F3209',
  barSoft: '#C27A52',
  barFaint: '#E3B79E',
  barPast: '#4A4A4A',
  scrim: 'rgba(0, 0, 0, 0.7)',
  toast: '#000000',
  device: '#000000',
  deviceTop: '#000000',
  deviceKey: '#5A5A5A',
  deviceScreen: '#1A1A1A',
  paperInk: '#000000',
  shadow: 'rgba(0, 0, 0, 0)',
  shadowNear: 'rgba(0, 0, 0, 0)',
  lift: 'rgba(0, 0, 0, 0)',
  head: '#000000',
  headSoft: '#FFFFFF',
  headPill: '#2B2B2B',
  headLine: '#FFFFFF',
  headAccent: '#FFB48F',
  headPeach: '#FFFFFF',
  headMuted: '#FFFFFF',
  onAvatar: '#000000',
  headOn: '#F4661B',
  headOnLine: '#FFFFFF',
  border: '#000000',
  pressed: '#F0F0F0',
  disabled: '#6B7280',
};

export const palettes = { light, dark, contrast };

// The colours of the little drawings (a laid table, a bag, a car). The same in every theme.
export const art = { plate: '#FFF4EC', rim: '#FFD8C2', bowl: '#FFFFFF', curry: '#E0621C', leaf: '#4E9F5A', yolk: '#F2B33D', peach: '#FFA26B', ink: '#18181B' };

// Plus Jakarta Sans is loaded one file per weight, so weight is chosen by family name. The design
// has three weights, regular, medium and semibold: bold is drawn semibold.
export const fonts = {
  400: 'PlusJakartaSans_400Regular',
  500: 'PlusJakartaSans_500Medium',
  600: 'PlusJakartaSans_600SemiBold',
  700: 'PlusJakartaSans_600SemiBold',
  italic: 'PlusJakartaSans_400Regular_Italic',
};

export const fontScales = { S: 0.9, M: 1, L: 1.15 };

// The text sizes of the design, at font size M: [size, line height, letter spacing in em].
// Line heights are the font's own (1.26 × size) rounded up, so nothing is clipped on Android.
// Anything else asked for is drawn in the nearest of these.
export const TYPE = [
  [10.5, 14, 0.057], // codes in capitals: IMC-011
  [11, 14, 0],
  [12, 16, 0],
  [13, 17, 0],
  [14, 18, 0],
  [15, 19, 0],
  [16, 21, 0],
  [17, 22, -0.012],
  [18, 23, 0],
  [20, 26, -0.015],
  [22, 28, -0.014],
  [24, 30, -0.017], // a page's title
  [26, 33, -0.019], // a desktop page's title
  [32, 40, -0.025],
  [40, 48, -0.025], // the amount to collect
];
export const typeScale = { display: 24, title: 22, item: 16, body: 14, label: 13, small: 12 };

// Layout density: padding, gaps, the height of fields, buttons and rows, and grid columns on a phone.
// Nothing that can be touched goes below the 44 px floor.
export const densities = {
  compact: { pad: 14, gap: 10, control: 48, button: 52, row: 56, columns: 4 },
  medium: { pad: 16, gap: 12, control: 52, button: 56, row: 64, columns: 3 },
  large: { pad: 20, gap: 16, control: 60, button: 64, row: 72, columns: 2 },
};

// list: a card that holds rows (a floor's dining areas, a kitchen and its dishes and chefs).
export const radius = { card: 20, list: 18, control: 16, button: 16, small: 12, tile: 14, big: 22, hero: 24, sheet: 28, pill: 999 };
export const space = { screen: 16, text: 20 };
export const breakpoints = { tablet: 768, desktop: 1024 };
