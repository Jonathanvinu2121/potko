import { Platform } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { useTheme } from '../theme';
import { Icon } from './Icon';

// The line drawings of the POTKO Restaurant POS design, copied from its boards: thin strokes with
// round ends on a 24-unit grid. A part is ['p', d] (a path), ['c', cx, cy, r, filled?] or
// ['r', x, y, w, h, rx, filled?]. sw is the stroke the design draws it with; vb its grid when not 24.
const GLYPHS = {
  // marks and arrows
  plus: { sw: 2.8, parts: [['p', 'M12 5v14M5 12h14']] },
  minus: { sw: 2.6, parts: [['p', 'M5 12h14']] },
  'arrow-right': { sw: 2.4, parts: [['p', 'M5 12h14M13 6l6 6-6 6']] },
  'chevron-right': { sw: 2, parts: [['p', 'm9 6 6 6-6 6']] },
  'chevron-left': { sw: 2, parts: [['p', 'm15 6-6 6 6 6']] },
  'chevron-down': { sw: 3, parts: [['p', 'm6 9 6 6 6-6']] },
  'chevron-up': { sw: 2.2, parts: [['p', 'm6 15 6-6 6 6']] },
  check: { sw: 2.8, parts: [['p', 'm5 12 5 5 9-10']] },
  'check-double': { sw: 2.4, parts: [['p', 'm2 12 4 4 8-9'], ['p', 'm10 15 1 1 9-10']] },
  close: { sw: 2.4, parts: [['p', 'M6 6l12 12M18 6 6 18']] },
  'cancel-circle': { sw: 2.4, parts: [['c', 12, 12, 9], ['p', 'm9 9 6 6M15 9l-6 6']] },
  bell: { sw: 1.8, parts: [['p', 'M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z'], ['p', 'M10 20.5a2 2 0 0 0 4 0']] },
  'bell-off': { sw: 1.8, parts: [['p', 'M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z'], ['p', 'M10 20.5a2 2 0 0 0 4 0'], ['p', 'M4 3.5l16 17']] },
  pot: { sw: 2, parts: [['p', 'M4 10h16v5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5z'], ['p', 'M2 10h20'], ['p', 'M9 6c0-1 1-1 1-2M14 6c0-1 1-1 1-2']] },
  'chevrons-right': { sw: 2.6, parts: [['p', 'm6 6 6 6-6 6M13 6l6 6-6 6']] },
  'check-circle': { sw: 1.8, parts: [['c', 12, 12, 9], ['p', 'm8 12 3 3 5-6']] },
  'plus-circle': { sw: 1.8, parts: [['c', 12, 12, 9], ['p', 'M12 8v8M8 12h8']] },
  ban: { sw: 2, parts: [['c', 12, 12, 9], ['p', 'M5.6 5.6l12.8 12.8']] },
  alert: { sw: 2, parts: [['p', 'M12 4 2.5 20h19z'], ['p', 'M12 10v4M12 17h.01']] },
  lock: { sw: 2.6, parts: [['r', 5, 11, 14, 10, 2], ['p', 'M8 11V8a4 4 0 0 1 8 0v3']] },
  dots: { sw: 1.9, parts: [['c', 5, 12, 1.2], ['c', 12, 12, 1.2], ['c', 19, 12, 1.2]] },
  help: { sw: 1.9, parts: [['c', 12, 12, 9], ['p', 'M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6M12 17h.01']] },
  // things
  undo: { sw: 2, parts: [['p', 'M9 14 4 9l5-5'], ['p', 'M4 9h10.5a5.5 5.5 0 0 1 0 11H11']] },
  redo: { sw: 2, parts: [['p', 'm15 14 5-5-5-5'], ['p', 'M20 9H9.5a5.5 5.5 0 0 0 0 11H13']] },
  fit: { sw: 2, parts: [['p', 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5']] },
  copy: { sw: 1.9, parts: [['r', 8, 8, 12, 12, 2], ['p', 'M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3']] },
  rupee: { sw: 2, parts: [['p', 'M7 4h10M7 8.5h10'], ['p', 'M7 4h3.5a4.5 4.5 0 0 1 0 9H7l7.5 7']] },
  pin: { sw: 1.9, parts: [['p', 'M12 21s7-6.2 7-11.5a7 7 0 0 0-14 0C5 14.8 12 21 12 21z'], ['c', 12, 9.5, 2.5]] },
  image: { sw: 1.9, parts: [['r', 3, 5, 18, 14, 3], ['c', 8.5, 10, 1.5], ['p', 'm4 18 5.5-5 3.5 3 3-2.5 5 4.5']] },
  camera: { sw: 1.9, parts: [['p', 'M4 8h3.5L9 5.5h6L16.5 8H20v11H4z'], ['c', 12, 13, 3.2]] },
  mail: { sw: 1.9, parts: [['r', 3, 5.5, 18, 13, 2.5], ['p', 'm4 7.5 8 6 8-6']] },
  calendar: { sw: 1.9, parts: [['r', 4, 5, 16, 15, 2.5], ['p', 'M4 10h16M8 3v4M16 3v4']] },
  key: { sw: 1.9, parts: [['c', 8, 15, 4], ['p', 'm11 12 8-8M16 7l3 3M14 9l2 2']] },
  badge: { sw: 1.9, parts: [['r', 3, 5, 18, 14, 2.5], ['c', 8.5, 11, 2], ['p', 'M5.5 16c.6-1.6 5.4-1.6 6 0M14.5 10H18M14.5 14H18']] },
  eye: { sw: 1.9, parts: [['p', 'M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z'], ['c', 12, 12, 2.8]] },
  download: { sw: 1.9, parts: [['p', 'M12 4v11M7.5 10.5 12 15l4.5-4.5M5 20h14']] },
  upload: { sw: 1.9, parts: [['p', 'M12 15V4M7.5 8.5 12 4l4.5 4.5M5 20h14']] },
  link: { sw: 1.9, parts: [['p', 'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1'], ['p', 'M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1']] },
  screen: { sw: 1.9, parts: [['r', 3, 5, 18, 11, 2], ['p', 'M8 20h8M12 16v4']] },
  pause: { sw: 2, parts: [['p', 'M9 6v12M15 6v12']] },
  phoneset: { sw: 1.9, parts: [['r', 7, 3, 10, 18, 2.5], ['p', 'M11 18h2']] },
  restore: { sw: 1.9, parts: [['p', 'M4 12a8 8 0 1 0 2.6-5.9'], ['p', 'M4 4v4.5h4.5']] },
  printer: { sw: 1.9, parts: [['p', 'M7 8V3h10v5'], ['p', 'M7 17H4V9.5A1.5 1.5 0 0 1 5.5 8h13A1.5 1.5 0 0 1 20 9.5V17h-3'], ['p', 'M7 14h10v7H7z']] },
  clipboard: { sw: 1.9, parts: [['r', 5, 4, 14, 17, 2.5], ['p', 'M9 4V3h6v1M9 10h6M9 14h6M9 18h3']] },
  cloche: { sw: 1.8, parts: [['p', 'M4 17h16'], ['p', 'M5.5 17a6.5 6.5 0 0 1 13 0'], ['p', 'M12 8.5V7']] },
  receipt: { sw: 1.8, parts: [['p', 'M6 3h12v18l-3-2-3 2-3-2-3 2z'], ['p', 'M9 8h6M9 12h6']] },
  search: { sw: 2, parts: [['c', 11, 11, 7], ['p', 'm20 20-3.5-3.5']] },
  filter: { sw: 2, parts: [['p', 'M4 5h16l-6 7.5V19l-4-2v-4.5z']] },
  flame: {
    sw: 2.2,
    parts: [
      ['p', 'M12 22c4 0 7-2.8 7-6.8 0-3.7-2.6-6.3-4.3-8.3-.4 1.9-1.3 3.1-2.6 3.8.3-3.1-.8-6-3.1-7.7.1 3.3-1.6 5.3-3.1 7.1C4.6 11.6 5 13.6 5 15.2 5 19.2 8 22 12 22z'],
      ['p', 'M12 22c-1.7 0-3-1.2-3-2.9 0-1.8 1.5-2.8 2.2-4.3.9 1.2 3.8 2.3 3.8 4.3 0 1.7-1.3 2.9-3 2.9z'],
    ],
  },
  send: { sw: 2, parts: [['p', 'M22 2 11 13'], ['p', 'M22 2 15 22l-4-9-9-4z']] },
  clock: { sw: 2.2, parts: [['c', 12, 12, 9], ['p', 'M12 7v5l3 2']] },
  note: { sw: 2, parts: [['p', 'M5 4h14v12l-4 4H5z'], ['p', 'M9 9h6M9 13h4']] },
  cutlery: { sw: 2, parts: [['p', 'M5 3v6a2.5 2.5 0 0 0 5 0V3M7.5 3v18'], ['p', 'M18 3c-2 1.2-3 3.6-3 7v3h3v8']] },
  home: { solid: true, parts: [['p', 'M12 3 3 10.5V21h6v-6h6v6h6V10.5z']] },
  grid: { sw: 2.2, parts: [['r', 3.5, 3.5, 7, 7, 2], ['r', 13.5, 3.5, 7, 7, 2], ['r', 3.5, 13.5, 7, 7, 2], ['r', 13.5, 13.5, 7, 7, 2]] },
  users: { sw: 1.9, parts: [['c', 9, 8, 3.5], ['p', 'M2.5 20a6.5 6.5 0 0 1 13 0'], ['p', 'M15.5 4.6a3.5 3.5 0 0 1 0 6.8'], ['p', 'M18 14.5a6.5 6.5 0 0 1 3.5 5.5']] },
  tag: { sw: 2, parts: [['p', 'M3 12V4h8l10 10-8 8z'], ['c', 7.5, 8, 1.2]] },
  bag: { sw: 2, parts: [['p', 'M5 8h14l-1.2 12H6.2z'], ['p', 'M9 8V6a3 3 0 0 1 6 0v2']] },
  'bag-heart': {
    sw: 1.8,
    parts: [['p', 'M5 8h14l-1.2 12H6.2z'], ['p', 'M9 8V6a3 3 0 0 1 6 0v2'], ['p', 'M12 17.5s-3-1.8-3-3.6a1.5 1.5 0 0 1 3-.4 1.5 1.5 0 0 1 3 .4c0 1.8-3 3.6-3 3.6z']],
  },
  bowl: { sw: 2.2, parts: [['p', 'M4 13h16a8 8 0 0 1-16 0z'], ['p', 'M9 5v4M12 4v5M15 5v4']] },
  pencil: { sw: 2, parts: [['p', 'M4 20h4L19 9l-4-4L4 16z'], ['p', 'm13.5 6.5 4 4']] },
  phone: { sw: 2, parts: [['p', 'M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2']] },
  car: { sw: 2, parts: [['p', 'M5 16V11l2-5h10l2 5v5'], ['p', 'M3 16h18v3H3z'], ['c', 7.5, 13, 0.6], ['c', 16.5, 13, 0.6]] },
  'dine-in': {
    vb: 48,
    sw: 2.4,
    parts: [['p', 'M24 11.5V13'], ['p', 'M16.5 21a7.5 7.5 0 0 1 15 0'], ['p', 'M14.5 21h19'], ['p', 'M9 26h30'], ['p', 'M15 26v12M33 26v12'], ['p', 'M4 19v19M4 31h6.5v7'], ['p', 'M44 19v19M44 31h-6.5v7']],
  },
  scooter: { vb: 28, sw: 1.8, parts: [['r', 3, 7, 10, 8, 1.5], ['p', 'M13 11h5l3 5v3'], ['p', 'M16 6h3'], ['c', 7, 20, 2.5], ['c', 21, 20, 2.5], ['p', 'M9.5 20h9']] },
  // the menu's categories
  'cat-roti': { sw: 1.9, parts: [['c', 12, 12, 8], ['c', 10, 10, 0.8, true], ['c', 14, 10, 0.8, true], ['c', 10, 14, 0.8, true], ['c', 14, 14, 0.8, true]] },
  'cat-bowl': { sw: 1.9, parts: [['p', 'M4 12h16a8 8 0 0 1-16 0z'], ['p', 'M9 4v4M12 3v5M15 4v4']] },
  'cat-leaf': { sw: 1.9, parts: [['p', 'M5 19c0-9 5-14 14-14 0 9-5 14-14 14z'], ['p', 'M5 19 13 11']] },
  'cat-drink': { sw: 1.9, parts: [['p', 'M6 8h12l-1.5 13h-9z'], ['p', 'M12 8l2-5h3'], ['p', 'M6.6 13h10.8']] },
  'cat-star': { sw: 1.9, parts: [['p', 'm12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z']] },
  // how a bill is paid
  cash: { sw: 1.9, parts: [['r', 2, 6, 20, 12, 2], ['c', 12, 12, 2.5]] },
  upi: { sw: 1.9, parts: [['r', 3, 3, 7, 7, 1], ['r', 14, 3, 7, 7, 1], ['r', 3, 14, 7, 7, 1], ['p', 'M14 14h3v3h-3zM20 14v.01M14 20h.01M17 20h4v-3']] },
  card: { sw: 1.9, parts: [['r', 2, 5, 20, 14, 2], ['p', 'M2 10h20M6 15h4']] },
  split: { sw: 1.9, parts: [['p', 'M16 3h5v5'], ['p', 'M8 3H3v5'], ['p', 'M12 22v-8.3a4 4 0 0 0-1.17-2.83L3 3'], ['p', 'm15 9 6-6']] },
  later: { sw: 1.9, parts: [['r', 4, 3, 16, 18, 2], ['p', 'M8 8h8M8 12h5'], ['c', 16, 16, 3], ['p', 'M16 15v1.2l.8.6']] },

  // the manager's pages: tabs and places
  home: { sw: 1.8, parts: [['p', 'M4 11 12 4l8 7'], ['p', 'M6 10v10h12V10'], ['p', 'M10 20v-5h4v5']] },
  tables: { sw: 1.8, parts: [['r', 4, 4, 6.5, 6.5, 1.5], ['r', 13.5, 4, 6.5, 6.5, 1.5], ['r', 4, 13.5, 6.5, 6.5, 1.5], ['r', 13.5, 13.5, 6.5, 6.5, 1.5]] },
  payments: { sw: 1.8, parts: [['r', 3, 6, 18, 12, 2.5], ['p', 'M3 10h18'], ['p', 'M7 15h3']] },
  kitchen: { sw: 2, parts: [['p', 'M4 11h16v3a6 6 0 0 1-6 6h-4a6 6 0 0 1-6-6z'], ['p', 'M2 11h20'], ['p', 'M9 7c0-1 1-1 1-2M13 7c0-1 1-1 1-2']] },
  'menu-card': { sw: 2, parts: [['r', 5, 3, 14, 18, 2.5], ['p', 'M9 8h6M9 12h6M9 16h4']] },
  bars: { sw: 2, parts: [['p', 'M4 20V10M10 20V4M16 20v-7M22 20H2']] },
  sliders: { sw: 2, parts: [['p', 'M4 7h10M18 7h2M4 17h2M10 17h10'], ['c', 16, 7, 2], ['c', 8, 17, 2]] },
  attention: { sw: 2.2, parts: [['p', 'M6 16V11a6 6 0 0 1 12 0v5l2 2H4z'], ['p', 'M10 21h4']] },
  store: { sw: 2.2, parts: [['p', 'M4 9h16l-1-4H5z'], ['p', 'M5 9v10h14V9'], ['p', 'M9 19v-5h6v5']] },
  // floors, areas and tables
  layers: { sw: 2.2, parts: [['p', 'm12 3 9 5-9 5-9-5z'], ['p', 'm3 13 9 5 9-5']] },
  table: { sw: 1.9, parts: [['p', 'M3 9h18'], ['p', 'M5 9v10M19 9v10'], ['p', 'M8 9V6h8v3']] },
  transfer: { sw: 1.8, parts: [['p', 'M4 8h13'], ['p', 'm13 4 4 4-4 4'], ['p', 'M20 16H7'], ['p', 'm11 12-4 4 4 4']] },
  merge: { sw: 1.8, parts: [['r', 3, 7, 7, 10, 2], ['r', 14, 7, 7, 10, 2], ['p', 'M10 12h4']] },
  'split-table': { sw: 1.8, parts: [['r', 3, 7, 18, 10, 2], ['p', 'M12 5v2M12 9.5v2M12 14v2M12 18.5v.5']] },
  apart: { sw: 1.8, parts: [['r', 2.5, 7, 6.5, 10, 2], ['r', 15, 7, 6.5, 10, 2]] },
  'floor-view': { sw: 2, parts: [['r', 3.5, 3.5, 17, 17, 3], ['r', 7, 7, 4, 4, 1], ['r', 13, 7, 4, 4, 1], ['r', 7, 13, 10, 4, 1]] },
  'list-view': { sw: 2, parts: [['p', 'M9 6h11M9 12h11M9 18h11'], ['c', 4.5, 6, 1], ['c', 4.5, 12, 1], ['c', 4.5, 18, 1]] },
  crown: { sw: 2, parts: [['p', 'M4 18h16'], ['p', 'M4 15 3 7l5 4 4-6 4 6 5-4-1 8z']] },
  tree: { sw: 2, parts: [['p', 'M12 3 6 11h3l-4 6h14l-4-6h3z'], ['p', 'M12 17v4']] },
  sun: { sw: 2, parts: [['c', 12, 12, 4], ['p', 'M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4']] },
  'table-plain': { sw: 2, parts: [['p', 'M4 8h16M6 8v10M18 8v10M4 12h16']] },
  vip: { sw: 2, parts: [['p', 'M4 17h16l1-9-5 4-4-6-4 6-5-4z']] },
  booth: { sw: 2, parts: [['p', 'M5 11V8a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v3'], ['p', 'M3 11h18v5H3z'], ['p', 'M5 16v3M19 16v3']] },
  infinity: { sw: 1.9, parts: [['p', 'M7 9a3 3 0 1 0 0 6c2.5 0 4.5-6 10-6a3 3 0 1 1 0 6c-5.5 0-7.5-6-10-6']] },
  'range-list': { sw: 1.9, parts: [['p', 'M10 6h10M10 12h10M10 18h10M4 6h1M4 12h1M4 18h1']] },
  // kitchens
  'chef-hat': { sw: 2, parts: [['p', 'M6 13.5V20h12v-6.5'], ['p', 'M6 13.5a4 4 0 1 1 1.6-7.7 4.5 4.5 0 0 1 8.8 0A4 4 0 1 1 18 13.5z']] },
  glass: { sw: 2, parts: [['p', 'M6 3h12l-1 7a5 5 0 0 1-10 0z'], ['p', 'M12 15v6M8 21h8']] },
  cake: { sw: 2, parts: [['p', 'M4 20h16v-8H4z'], ['p', 'M4 15c2 1.5 4 1.5 6 0s4-1.5 6 0 4 1.5 4 0'], ['p', 'M12 12V8M12 5v.5']] },
  delivery: { sw: 1.9, parts: [['c', 6.5, 17, 2.5], ['c', 17.5, 17, 2.5], ['p', 'M9 17h6l-2-7H9'], ['p', 'M15 10h3l2 4']] },
  // people and access
  user: { sw: 1.9, parts: [['c', 12, 8, 4], ['p', 'M4 20a8 8 0 0 1 16 0']] },
  'user-off': { sw: 1.9, parts: [['c', 10, 8, 4], ['p', 'M3 20a7 7 0 0 1 11-5.7'], ['c', 18, 17, 3.5], ['p', 'm15.5 19.5 5-5']] },
  shield: { sw: 2.2, parts: [['p', 'M12 3 5 6v5c0 4.5 3 8 7 10 4-2 7-5.5 7-10V6z']] },
  'shield-check': { sw: 1.8, parts: [['p', 'M12 3 5 6v5c0 4.5 3 8 7 10 4-2 7-5.5 7-10V6z'], ['p', 'm9 12 2 2 4-4']] },
  'cloche-base': { sw: 2.2, parts: [['p', 'M4 15h16'], ['p', 'M5.5 15a6.5 6.5 0 0 1 13 0'], ['p', 'M12 8.5V7'], ['p', 'M3 19h18']] },
  money: { sw: 1.9, parts: [['r', 3, 6, 18, 12, 2.5], ['c', 12, 12, 2.5]] },
  percent: { sw: 1.9, parts: [['p', 'M19 5 5 19'], ['c', 7, 7, 2.5], ['c', 17, 17, 2.5]] },
  'sign-in': { sw: 1.9, parts: [['p', 'M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3'], ['p', 'M10 16l4-4-4-4M14 12H4']] },
  'sign-out': { sw: 1.9, parts: [['p', 'M9 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h3'], ['p', 'M14 16l4-4-4-4M18 12H8']] },
  trash: { sw: 1.9, parts: [['p', 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13']] },
  kebab: { solid: true, parts: [['c', 12, 5.5, 1.7, true], ['c', 12, 12, 1.7, true], ['c', 12, 18.5, 1.7, true]] },
  // requests
  'receipt-x': { sw: 2, parts: [['p', 'M6 3h12v18l-3-2-3 2-3-2-3 2z'], ['p', 'm9.5 9.5 5 5M14.5 9.5l-5 5']] },
  backspace: { sw: 2, parts: [['p', 'M9 5h11v14H9l-6-7z'], ['p', 'm12 9.5 5 5M17 9.5l-5 5']] },
};

export const glyphNames = Object.keys(GLYPHS);

// A drawing is never read out (the words beside it are). On the web only aria-hidden is understood.
export const HIDDEN = Platform.OS === 'web' ? { 'aria-hidden': true } : { accessible: false, importantForAccessibility: 'no-hide-descendants' };

// One drawing. color is a token name (primary, textSecondary…) or a colour; stroke overrides the
// design's line width.
export function Glyph({ name, size = 24, color = 'text', stroke, style }) {
  const t = useTheme();
  const g = GLYPHS[name];
  if (!g) return null;
  const c = t.c[color] ?? color;
  const vb = g.vb ?? 24;
  return (
    <Svg
      width={size}
      height={size}
      viewBox={`0 0 ${vb} ${vb}`}
      fill={g.solid ? c : 'none'}
      stroke={g.solid ? 'none' : c}
      strokeWidth={stroke ?? g.sw ?? 2}
      strokeLinecap="round"
      strokeLinejoin="round"
      style={style}
      pointerEvents="none"
      {...HIDDEN}
    >
      {g.parts.map((part, i) => {
        const [kind, ...a] = part;
        if (kind === 'p') return <Path key={i} d={a[0]} />;
        if (kind === 'c') return <Circle key={i} cx={a[0]} cy={a[1]} r={a[2]} fill={a[3] ? c : 'none'} />;
        return <Rect key={i} x={a[0]} y={a[1]} width={a[2]} height={a[3]} rx={a[4]} fill={a[5] ? c : 'none'} />;
      })}
    </Svg>
  );
}

// A drawing from the design when there is one by that name, else the icon of that name from the
// icon set: screens can name either.
export function Mark({ name, size = 24, color = 'text', stroke }) {
  if (GLYPHS[name]) return <Glyph name={name} size={size} color={color} stroke={stroke} />;
  return <Icon name={name} size={size} color={color} />;
}
