const express = require('express');
const bcrypt = require('bcryptjs');
const db = require('../db');
const { AppError } = require('../errors');
const crypto = require('crypto');
const { signToken, loginLimiter, startSession, deviceName, clientIp } = require('../auth');
const { createRestaurant, publicRestaurant, getRestaurant } = require('../restaurants');
const { permissionsOf, discountLimit } = require('../permissions');
const { settingsOf } = require('../settings');
const { audit } = require('../orders');

const router = express.Router();

const ROLE_LABELS = { admin: 'an Admin', manager: 'a Manager', cashier: 'a Cashier', chef: 'a Chef', waiter: 'a Waiter' };

// What the app is allowed to know about a user (never the hashes).
const publicUser = (u) => ({
  id: u.id,
  name: u.name,
  login_id: u.login_id,
  role: u.role,
  restaurant_id: u.restaurant_id,
  phone: u.phone,
  email: u.email,
  discount_limit_pct: u.discount_limit_pct,
  discount_limit: discountLimit(u),
  can_collect_payment: u.can_collect_payment,
  payment_access: u.payment_access,
  access: u.access || {},
  permissions: permissionsOf(u),
  terminals: u.terminals || [],
  image_id: u.image_id,
  active: u.active,
  has_pin: !!u.pin_hash,
  created_at: u.created_at,
  last_login_at: u.last_login_at,
});

// A user row with the kitchen terminals they are assigned to.
const USER_SELECT = `
  SELECT u.*, COALESCE((SELECT json_agg(ut.terminal_id) FROM user_terminals ut WHERE ut.user_id = u.id), '[]') AS terminals
    FROM users u`;

const locked = (seconds) => new AppError(429, 'locked', 'Too many wrong tries', { retryAfter: seconds });
const tryLater = (key) => {
  const wait = loginLimiter.lockedFor(key);
  if (wait) throw locked(wait);
};

// Signs the person in on this device and answers with everything the app starts from.
async function enter(req, user, more) {
  const sessionId = await startSession(db, user, req);
  await audit(db, { restaurantId: user.restaurant_id, userId: user.id, action: 'session.login', entity: 'user', entityId: user.id, new: { device: deviceName(req.headers['user-agent']), ...more } });
  return { token: signToken(user, sessionId), user: publicUser(user), restaurant: publicRestaurant(await getRestaurant(db, user.restaurant_id)) };
}

// ---------- The first page ----------

const demo = () => process.env.POTKO_DEMO === 'in-memory' && /@127\.0\.0\.1:\d+\//.test(process.env.DATABASE_URL || '');
const restaurantCount = async (q = db) => (await q.query('SELECT count(*)::int AS n FROM restaurants')).rows[0].n;

// Who may set up a restaurant on this server (SIGNUP in its settings):
//   open     anyone (the public demo)
//   code     whoever has the setup code (SETUP_CODE)
//   not set  only the first restaurant, with the setup code: the server of one restaurant
function signupMode(restaurants) {
  if (process.env.SIGNUP === 'open') return 'open';
  return process.env.SIGNUP === 'code' || restaurants === 0 ? 'code' : 'closed';
}

// GET /auth/start — what the app's first page needs to know about this server.
//   restaurants  0, 1 or 2 (several)      signup  open | code | closed, and ready: it can be done now
//   demo         what is set up here is gone at the next restart
//   web          the app is at this address too, so a link to it can be sent
//   sample       { code, name } of the restaurant that anybody may look around in (developer mode, below)
router.get('/start', async (req, res) => {
  const n = await restaurantCount();
  const signup = signupMode(n);
  const sample = devAllowed(req) ? (await db.query('SELECT code, name FROM restaurants ORDER BY id LIMIT 1')).rows[0] : null;
  res.json({ restaurants: Math.min(n, 2), signup, ready: signup !== 'code' || !!process.env.SETUP_CODE, demo: demo(), web: !!process.env.POTKO_WEB_DIR, sample: sample ?? null });
});

const byCode = async (code) => (await db.query('SELECT id, name, code FROM restaurants WHERE code = $1', [code])).rows[0];
const readCode = (value) => String(value ?? '').replace(/\D/g, '');

// GET /auth/restaurant/:code — the name of the restaurant with this code, to say "is this yours?".
router.get('/restaurant/:code', async (req, res) => {
  const key = `code:${clientIp(req)}`;
  tryLater(key);
  const found = await byCode(readCode(req.params.code));
  if (!found) {
    const wait = loginLimiter.fail(key);
    if (wait) throw locked(wait);
    throw new AppError(404, 'no_restaurant', 'No restaurant has this code. Check the six digits with your manager.');
  }
  res.json({ code: found.code, name: found.name });
});

// ---------- Signing in ----------

// Whose Staff ID it is. It belongs to one restaurant, so the app sends the restaurant's code too.
// Without a code (an app from before codes) the Staff ID has to be the only one of its kind here.
async function findPerson(loginId, code) {
  const restaurant = code ? await byCode(code) : null;
  if (code && !restaurant) throw new AppError(404, 'no_restaurant', 'No restaurant has this code. Check the six digits with your manager.');
  const { rows } = await db.query(
    `${USER_SELECT} WHERE lower(u.login_id) = lower($1) AND u.active AND u.deleted_at IS NULL AND ($2::int IS NULL OR u.restaurant_id = $2) LIMIT 2`,
    [loginId, restaurant?.id ?? null]
  );
  if (rows.length > 1) throw new AppError(409, 'restaurant_needed', 'More than one restaurant has this Staff ID. Enter your restaurant code first.');
  return { user: rows[0], restaurantId: restaurant?.id ?? rows[0]?.restaurant_id ?? 0 };
}

// POST /auth/login { restaurant?, loginId, password, role, otp? }      restaurant: its six-digit code
// When the restaurant has switched on one-time codes for this role, the password alone answers
// 401 "otp_required"; the user then types the code a manager or admin generated for them.
router.post('/login', async (req, res) => {
  const loginId = String(req.body?.loginId || '').trim();
  const password = String(req.body?.password || '');
  const role = req.body?.role;
  const otp = String(req.body?.otp || '').trim();
  if (!loginId || !password) throw new AppError(400, 'missing_fields', 'Enter your ID and password');

  const { user, restaurantId } = await findPerson(loginId, readCode(req.body?.restaurant));
  // Wrong tries count for this restaurant's Staff ID, not for the same ID next door.
  const key = `login:${restaurantId}:${loginId.toLowerCase()}`;
  tryLater(key);
  const fail = (code, message) => {
    const wait = loginLimiter.fail(key);
    if (wait) throw locked(wait);
    throw new AppError(401, code, message);
  };
  const ok = user ? await bcrypt.compare(password, user.password_hash) : false;
  if (!ok) fail('wrong_credentials', 'Wrong ID or password');

  // The role picked on the first screen must be the user's real role. A cashier works in the
  // manager's workspace, so "Manager" on the first screen lets them in too.
  const sameDesk = role === 'manager' && user.role === 'cashier';
  if (role && role !== user.role && !sameDesk) {
    throw new AppError(403, 'wrong_role', `This ID is not ${ROLE_LABELS[role] || 'that role'}`);
  }

  const restaurant = await getRestaurant(db, user.restaurant_id);
  if ((settingsOf(restaurant.settings).otp_roles || []).includes(user.role)) {
    if (!otp) throw new AppError(401, 'otp_required', 'Enter the one-time code from your manager');
    const code = await db.query('SELECT code_hash FROM login_otps WHERE user_id = $1 AND expires_at > now()', [user.id]);
    const match = code.rows[0] ? await bcrypt.compare(otp, code.rows[0].code_hash) : false;
    if (!match) fail('wrong_otp', 'Wrong or expired code. Ask your manager for a new one.');
    await db.query('DELETE FROM login_otps WHERE user_id = $1', [user.id]); // a code works once
  }
  loginLimiter.clear(key);
  res.json(await enter(req, user));
});

// ---------- A new restaurant ----------
// A server handed to a client starts empty. The first person to open the app sets up the
// restaurant and becomes its admin; after that the set-up is closed, unless SIGNUP says otherwise
// (above). It needs the setup code that the person who installed the server put in its settings
// (SETUP_CODE), so a stranger who finds the server first cannot claim it.

const sameCode = (a, b) => {
  const x = crypto.createHash('sha256').update(String(a)).digest();
  const y = crypto.createHash('sha256').update(String(b)).digest();
  return crypto.timingSafeEqual(x, y);
};

// The demo keeps everything in memory: a stranger who fills it with restaurants is stopped.
const DEMO_FULL = 150;
const AN_HOUR = 60 * 60 * 1000;
const PER_HOUR = 10;
const made = new Map(); // address -> when it set up restaurants, the last hour

// GET /auth/setup — needed: no restaurant yet; ready: a setup code is configured on the server.
// (What the app asked before GET /auth/start; an installed app may still ask it.)
router.get('/setup', async (req, res) => {
  res.json({ needed: (await restaurantCount()) === 0, ready: !!process.env.SETUP_CODE });
});

// POST /auth/setup { setupCode?, restaurantName, adminName, loginId, password, pin }
// Creates the restaurant and its admin, and signs the admin in (same answer as /auth/login).
router.post('/setup', async (req, res) => {
  const ip = clientIp(req);
  const key = `setup:${ip}`;
  tryLater(key);
  const count = await restaurantCount();
  const mode = signupMode(count);
  const done = () => new AppError(409, 'setup_done', 'This restaurant is already set up. Sign in instead.');
  if (mode === 'closed') throw done();
  if (mode === 'code') {
    if (!process.env.SETUP_CODE) throw new AppError(503, 'setup_not_ready', 'This server is not ready for set-up yet. Ask the person who gave you the app for the setup code.');
    if (!sameCode(String(req.body?.setupCode || '').trim(), process.env.SETUP_CODE.trim())) {
      const wait = loginLimiter.fail(key);
      if (wait) throw locked(wait);
      throw new AppError(403, 'wrong_setup_code', 'Wrong setup code');
    }
  }
  if (demo() && count >= DEMO_FULL) throw new AppError(503, 'demo_full', 'The demo is full. It starts afresh several times a day: try again later.');
  const lately = (made.get(ip) || []).filter((at) => Date.now() - at < AN_HOUR);
  if (lately.length >= PER_HOUR) throw new AppError(429, 'too_many', 'Several restaurants were set up from here in the last hour. Try again later.');

  const created = await db.tx(async (client) => {
    if (process.env.SIGNUP !== 'open' && process.env.SIGNUP !== 'code') {
      // Only the first: a second set-up at the same moment waits here, then finds the restaurant and stops.
      await client.query('LOCK TABLE restaurants IN EXCLUSIVE MODE');
      if ((await restaurantCount(client)) > 0) throw done();
    }
    const result = await createRestaurant(client, req.body || {});
    await audit(client, { restaurantId: result.restaurantId, userId: result.userId, action: 'restaurant.setup', entity: 'restaurant', entityId: result.restaurantId, new: { name: result.restaurantName, admin: result.adminName } });
    return result;
  });
  loginLimiter.clear(key);
  made.set(ip, [...lately, Date.now()]);
  const { rows } = await db.query(`${USER_SELECT} WHERE u.id = $1`, [created.userId]);
  res.status(201).json(await enter(req, rows[0]));
});

// ---------- Developer mode ----------
// Signing in as any person without typing an ID and password, to make testing quick. It exists
// only on a test server on the developer's own computer:
//   - it needs DEV_LOGIN=1 in the server's environment,
//   - it is always off on a hosted server (NODE_ENV=production, or Render),
//   - it is refused for requests that arrive through a tunnel or proxy (a shared public link),
//     unless DEV_LOGIN=public was set on purpose.
// The one hosted exception is the public demo (src/demo.js): it runs on its own throwaway database
// in memory on the same machine, never on a restaurant's database.
// It opens only the first restaurant, the one with the sample data: what a visitor to the demo sets up
// is behind the password they chose.
const SAMPLE = 'u.restaurant_id = (SELECT min(id) FROM restaurants) AND u.active AND u.deleted_at IS NULL';
function devAllowed(req) {
  const flag = process.env.DEV_LOGIN;
  if (flag !== '1' && flag !== 'public') return false;
  if ((process.env.NODE_ENV === 'production' || process.env.RENDER) && !demo()) return false;
  if (flag === 'public') return true;
  return !req.headers['x-forwarded-for'] && !req.headers['cf-connecting-ip'] && !req.headers['cf-ray'];
}

// GET /auth/dev — is developer mode on, and who can be signed in as.
router.get('/dev', async (req, res) => {
  if (!devAllowed(req)) return res.json({ enabled: false });
  const { rows } = await db.query(
    `SELECT u.id, u.name, u.role, u.login_id
       FROM users u
      WHERE ${SAMPLE}
      ORDER BY array_position(ARRAY['admin', 'manager', 'cashier', 'waiter', 'chef'], u.role), u.name
      LIMIT 40`
  );
  res.json({ enabled: true, users: rows });
});

// POST /auth/dev-login { userId }
router.post('/dev-login', async (req, res) => {
  if (!devAllowed(req)) throw new AppError(404, 'not_found', 'No such endpoint');
  const { rows } = await db.query(`${USER_SELECT} WHERE u.id = $1 AND ${SAMPLE}`, [Number(req.body?.userId)]);
  if (!rows[0]) throw new AppError(404, 'no_user', 'No such person');
  res.json(await enter(req, rows[0], { developer_mode: true }));
});

module.exports = router;
module.exports.publicUser = publicUser;
module.exports.USER_SELECT = USER_SELECT;
