// The little drawing on a category's card when it has no picture of its own: worked out from its
// name, so a new category gets one without anybody choosing it. The first line with a word that the
// name has (from the start of a word: "tea" is not found in "steak") wins.
// Outline icons only, so the cards look like one set.
const ICONS = [
  ['special|signature|chef|today|recommend|favou?rite|popular|must try', 'star-outline'],
  ['combo|thali|meal|platter|buffet', 'silverware-fork-knife'],
  ['breakfast|brunch|egg', 'egg-outline'],
  ['soup|shorba|rasam|chinese|noodle|hakka|asian|thai|momo|dim ?sum|oriental|pasta|italian', 'bowl-mix-outline'],
  ['pizza|burger|slider|sandwich|wrap|frankie|kathi|hot ?dog|taco|mexican|nacho|fries|snack|chaat|finger|street|fast food', 'food-outline'],
  ['biryani|rice|pulao|pulav', 'pot-steam-outline'],
  ['bread|roti|naan|paratha|kulcha|chapati', 'bread-slice-outline'],
  ['kebab|kabab|tikka|tandoor|grill|bbq|barbe|sizzler', 'grill-outline'],
  ['chicken|mutton|meat|lamb|non[ -]?veg|fish|sea ?food|prawn', 'food-drumstick-outline'],
  ['starter|appeti|small plate|side|salad|raita|green', 'sprout-outline'],
  ['mocktail|cocktail|cooler|wine', 'glass-cocktail'],
  ['beer|bar\\b|liquor|spirit|whisk', 'beer-outline'],
  ['coffee|teas?\\b|chai|hot drink|hot bev', 'coffee-outline'],
  ['water|soda|soft drink|cold drink|bottle', 'bottle-soda-outline'],
  ['drink|beverage|juice|shake|lassi|smoothie', 'cup-outline'],
  ['dessert|sweet|cake|pastr|bakery|mithai|ice ?cream|kulfi|gelato', 'cake-variant-outline'],
  ['fruit', 'food-apple-outline'],
  ['kid|child|candy', 'candy-outline'],
  ['dosa|idli|south|uttapam|vada', 'pot-outline'],
  ['main|curry|gravy|course|indian|paneer|dal', 'room-service-outline'],
  ['veg', 'sprout-outline'],
].map(([words, icon]) => [new RegExp(`\\b(?:${words})`, 'i'), icon]);

export const categoryIcon = (name) => ICONS.find(([words]) => words.test(String(name ?? '')))?.[1] ?? 'silverware-fork-knife';

// The design's own drawing for a category, where it has one; else the icon above.
const GLYPH = {
  'star-outline': 'cat-star',
  'pot-steam-outline': 'cat-bowl',
  'bowl-mix-outline': 'bowl',
  'bread-slice-outline': 'cat-roti',
  'sprout-outline': 'cat-leaf',
  'cup-outline': 'cat-drink',
  'coffee-outline': 'cat-drink',
  'bottle-soda-outline': 'cat-drink',
  'glass-cocktail': 'cat-drink',
  'room-service-outline': 'cloche',
  'silverware-fork-knife': 'cutlery',
};
export const categoryGlyph = (name) => GLYPH[categoryIcon(name)] ?? categoryIcon(name);
