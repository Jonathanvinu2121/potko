// Passwords the server makes up: the first one of a new person, and one for somebody who lost theirs.
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const { endSessions } = require('./auth');
const { audit } = require('./orders');

// A first password that is easy to read out and to type on a phone: a kitchen word and four digits. A
// million of them, and five wrong tries lock the Staff ID.
const WORDS = `mint basil clove cumin saffron pepper ginger garlic lemon mango papaya guava lychee melon peach plum cherry olive
  honey butter paneer sesame almond cashew walnut raisin coconut tamarind jaggery cocoa coffee chai lassi sherbet falooda kulfi barfi
  halwa ladoo jalebi samosa pakora kachori dosa idli vada uttapam appam poha upma biryani pulao khichdi curry korma tikka kebab naan
  roti paratha kulcha phulka papad pickle chutney raita salad soup toast sandwich burger pizza pasta noodle dimsum momo waffle pancake
  muffin cookie brownie pudding custard sorbet toffee caramel vanilla orange banana berry grape apple carrot beetroot spinach pumpkin
  tomato potato radish turnip celery lettuce mustard fennel nutmeg cardamom cinnamon tandoor ladle platter`.split(/\s+/);
const makePassword = () => `${WORDS[crypto.randomInt(WORDS.length)]}${crypto.randomInt(1000, 10000)}`;

// For whoever runs the server (npm run password:reset). People get a new password from their manager or
// admin, in the app; the only admin of a restaurant has nobody there to ask.
//   { people, password }   people: everybody with this Staff ID, and only if it is one, their new password
async function resetPassword(q, loginId, code = null) {
  const { rows: people } = await q.query(
    `SELECT u.id, u.name, u.role, u.login_id, u.restaurant_id, r.name AS restaurant, r.code
       FROM users u JOIN restaurants r ON r.id = u.restaurant_id
      WHERE lower(u.login_id) = lower($1) AND u.active AND u.deleted_at IS NULL AND ($2::text IS NULL OR r.code = $2) ORDER BY r.id`,
    [loginId, code]
  );
  if (people.length !== 1) return { people };
  const [person] = people;
  const password = makePassword();
  await q.query('UPDATE users SET password_hash = $2 WHERE id = $1', [person.id, await bcrypt.hash(password, 10)]);
  await endSessions(q, { userId: person.id, reason: 'credential_reset' }); // an open screen notices within half a minute
  await audit(q, { restaurantId: person.restaurant_id, userId: null, action: 'user.edit', entity: 'user', entityId: person.id, old: { name: person.name, role: person.role }, new: { password: 'reset' } });
  return { people, password };
}

module.exports = { makePassword, resetPassword };
