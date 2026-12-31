// The breadcrumb trail in the header: where this screen sits, with every step before it a link back.
// Worked out from the screen's address, so a new screen gets a trail without doing anything; a screen
// can also pass its own.

// Places with a name of their own: [name, icon, shorter name as a step above another]. The first
// place of each workspace is its home.
const PLACES = {
  '/overview': ['Overview', 'home'],
  '/orders': ['Tables', 'view-grid-outline'],
  '/orders/new': ['New order', 'plus-circle-outline'],
  '/payments': ['Payments', 'cash-register'],
  '/payments/approvals': ['Approvals', 'shield-check-outline'],
  '/more/help': ['Help', 'help-circle-outline'],
  '/more': ['More', 'dots-horizontal-circle-outline'],
  '/more/menu': ['Menu', 'silverware-fork-knife'],
  '/more/menu/item': [null, 'food-outline'],
  '/more/menu/import': ['Import', 'file-upload-outline'],
  '/more/menu/preview': ['Preview', 'eye-outline'],
  '/more/tables': ['Tables', 'table-furniture'],
  '/more/kitchens': ['Kitchens', 'chef-hat'],
  '/more/staff': ['Staff', 'account-group-outline'],
  '/more/staff/edit': [null, 'account-edit-outline'],
  '/more/reports': ['Reports', 'chart-bar'],
  '/more/settings': ['Settings', 'cog-outline'],
  '/more/settings/profile': ['Profile', 'storefront-outline'],
  '/more/settings/appearance': ['Appearance', 'palette-outline'],
  '/more/settings/pin': ['Manager PIN', 'lock-outline'],
  '/more/settings/security': ['Security', 'shield-check-outline'],
  '/more/settings/password': ['Password', 'key-outline'],
  '/more/settings/devices': ['POS & Devices', 'printer-outline'],
  '/more/settings/preferences': ['Preferences', 'tune-variant'],
  '/more/settings/audit': ['Audit Log', 'clipboard-text-clock-outline'],
  '/new-order': ['New Order', 'home'],
  '/new-order/tables': ['Floor Plan', 'view-grid-outline'],
  '/new-order/menu': ['Menu Categories', 'view-grid-outline', 'Menu'],
  '/new-order/preview': [null, 'clipboard-check-outline'],
  '/new-order/details': [null, 'account-outline'],
  '/given-orders': ['Orders', 'receipt-text-outline'],
  '/ready': ['Ready', 'check-circle-outline'],
  '/bills': ['Bills', 'receipt-text-outline'],
  '/board': ['Kitchen', 'home'],
  '/dishes': ['My Dishes', 'silverware-fork-knife'],
  '/customise': ['Settings', 'cog-outline'],
  '/start': ['Welcome', 'home'],
  '/setting-up': ['Set up', 'storefront-outline'],
  '/setting-up/restaurant': ['Restaurant', 'storefront-outline'],
  '/setting-up/tables': ['Tables', 'table-furniture'],
  '/setting-up/menu': ['Menu', 'silverware-fork-knife'],
  '/setting-up/menu/import': ['Import', 'file-upload-outline'],
  '/setting-up/kitchens': ['Kitchens', 'chef-hat'],
  '/setting-up/staff': ['Staff', 'account-group-outline'],
  '/setting-up/billing': ['Bills', 'receipt-text-outline'],
};

// What a waiter's tablet calls some of them.
const ON_TABLET = { '/new-order': 'New order', '/new-order/tables': 'Dine-in' };

// Steps of an address that are no page of their own.
const THROUGH = { split: 'call-split', merge: 'call-merge', transfer: 'swap-horizontal', order: 'receipt-text-outline', bill: 'receipt-text-outline', add: 'plus-circle-outline', approval: 'shield-check-outline', staff: 'account-outline' };

// The icon of a page about one thing (a table's order, a person, a category), by where it is.
const ONE = { '/given-orders': 'receipt-text-outline', '/orders': 'receipt-text-outline', '/kitchen': 'pot-steam-outline', '/more/tables': 'view-grid-outline', '/more/kitchens': 'silverware-fork-knife', '/more/menu': 'shape-outline', '/more/staff': 'account-outline', '/more/reports/staff': 'account-outline' };

// The first pages of a waiter's tabs: the floor plan stands before them.
const FLOOR_FIRST = ['/new-order', '/given-orders', '/ready'];

// Where a page is found when its address does not say it: [address, page]
const UNDER = { '/dishes': '/board', '/kitchen': '/board', '/new-order/preview': '/new-order/menu' };

// pathname: "/more/staff/12"; title: this page's own name (the last step, never a link);
// home: the first page of this person's workspace, above pages that belong to no section;
// tablet: it is shown on a waiter's tablet.
export function crumbsFor(pathname, title, home, tablet) {
  const segments = String(pathname || '').split('/').filter(Boolean);
  const full = `/${segments.join('/')}`;
  const trail = [];
  const add = (path) => {
    const [label, icon, short] = PLACES[path] ?? [];
    if (label && !trail.some((c) => c.href === path)) trail.push({ label: (tablet && ON_TABLET[path]) || (short ?? label), icon, href: path });
  };
  if (full === '/customise' && home) add(home);
  // A waiter's three tabs open under the floor plan, the map of every table.
  if (FLOOR_FIRST.includes(full)) add('/new-order/tables');
  const above = UNDER[full] ?? UNDER[`/${segments[0] ?? ''}`];
  if (above) {
    if (above.startsWith('/new-order/')) add('/new-order');
    add(above);
  }
  // A table of New Order is found among the tables.
  if (/^\/new-order\/(order|split|merge|transfer)\//.test(full)) {
    add('/new-order');
    add('/new-order/tables');
  }
  let path = '';
  segments.slice(0, -1).forEach((segment) => {
    path += `/${segment}`;
    add(path);
  });
  const known = PLACES[full];
  const parent = `/${segments.slice(0, -1).join('/')}`;
  const step = segments[segments.length - 2];
  trail.push({ label: (tablet && ON_TABLET[full]) || (known?.[0] ?? title ?? segments[segments.length - 1] ?? ''), icon: known?.[1] ?? THROUGH[step] ?? ONE[parent] ?? null });
  // The manager's tab pages show their tab's drawing before their name; More, a list of places, shows
  // its dots before every page under it too ("··· More › Staff"), as the design's boards do.
  const first = trail[0];
  const where = first?.href ?? full;
  if (TAB_GLYPH[where] && (trail.length === 1 || where === '/more')) [first.glyph, first.glyphColor] = TAB_GLYPH[where];
  return trail;
}

// [drawing, colour]: orange, as on the boards.
const TAB_GLYPH = { '/overview': ['home', 'headAccent'], '/orders': ['tables', 'headAccent'], '/payments': ['payments', 'headAccent'], '/more': ['dots', 'headAccent'] };
