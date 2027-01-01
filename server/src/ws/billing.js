// Money and trust: discounts, manager approvals, asking for the bill, taking payment, refunds
// and closing the table. A waiter alone can never cancel cooked food or give a discount above
// their limit, and nothing marks a bill paid except a confirmed payment.
const bcrypt = require('bcryptjs');
const db = require('../db');
const { AppError } = require('../errors');
const { loginLimiter } = require('../auth');
const { getOrder, refreshOrder, audit, allSettled, amountDue, billFor, restaurantSettings, releaseTable, DEAD, SETTLED_SQL, TABLE_STATUS } = require('../orders');
const { discountPct, lineOff, paise, rupees } = require('../bill');
const { getApproval } = require('../approvals');
const { can, need, nameFor, permissionsOf } = require('../permissions');
const { approvalFor } = require('../scope');
const ws = require('./events');
const { publishOrder } = require('./publish');
const { lockOwnOrder, checkOwner, CLOSED } = require('./orders');

const text = (value, max) => String(value ?? '').trim().slice(0, max) || null;
const money = (value) => Math.round(Number(value) * 100) / 100;

// Reads a discount: { type: 'pct' | 'amount', value }. Older apps send { pct }.
function readDiscount(input) {
  const type = input?.type === 'amount' ? 'amount' : 'pct';
  const value = money(input?.value ?? input?.pct ?? 0);
  if (!Number.isFinite(value) || value < 0) throw new AppError(400, 'bad_discount', 'Enter a discount amount');
  if (type === 'pct' && value > 100) throw new AppError(400, 'bad_pct', 'Enter a discount between 0 and 100 percent');
  return { type, value };
}

// The order with this discount on it: on the dish itemId, or on the whole bill.
//   bill      what it then comes to
//   off, of   what the discount takes off, and what it is taken from
//   pct       every discount on the bill together, as a share of the items total: what a person's
//             limit is compared with
function withDiscount(order, itemId, discount, settings) {
  let item = null;
  if (itemId != null) {
    item = order.items.find((i) => i.id === Number(itemId) && !DEAD.includes(i.status));
    if (!item) throw new AppError(404, 'no_item', 'That item is not on this order');
  }
  const next = item
    ? { ...order, items: order.items.map((i) => (i.id === item.id ? { ...i, discount_type: discount.type, discount_value: discount.value } : i)) }
    : { ...order, discount_type: discount.type, discount_value: discount.value };
  const bill = billFor(next, settings);
  const dishes = order.items.some((i) => !DEAD.includes(i.status) && lineOff(i) > 0);
  const of = item ? rupees(item.qty * paise(item.unit_price)) : rupees(paise(order.subtotal) - paise(bill.item_discount));
  if (discount.type === 'amount' && discount.value > of) throw new AppError(400, 'bad_discount', item ? 'The discount cannot be more than the dish' : 'The discount cannot be more than the bill');
  const off = item ? rupees(lineOff({ ...item, discount_type: discount.type, discount_value: discount.value })) : rupees(paise(bill.discount_amount) - paise(bill.item_discount));
  // Without discounts on dishes the bill's own figure is the share, exactly as it was entered.
  const pct = !item && !dishes ? discountPct(discount.type, discount.value, order.subtotal) : discountPct('amount', bill.discount_amount, order.subtotal);
  return { item, bill, off, of, pct };
}

// Writes a discount on the dish (item) or on the whole bill (orderId). A value of 0 takes it off.
function saveDiscount(client, orderId, item, discount, reason, by) {
  return client.query(
    `UPDATE ${item ? 'order_items' : 'orders'} SET discount_type = $1, discount_value = $2, discount_reason = $3, discount_by = $4 WHERE id = $5`,
    [discount.type, discount.value, discount.value > 0 ? reason : null, discount.value > 0 ? by : null, item ? item.id : orderId]
  );
}

// Before a bill can be asked for or paid: nothing still with the kitchen or waiting to be
// delivered, and no request still waiting for a manager.
function checkBillable(order) {
  if (!allSettled(order)) throw new AppError(409, 'not_all_delivered', 'Serve or remove every item first');
  if (order.pending_approvals.length > 0) throw new AppError(409, 'approval_pending', 'A manager approval is still pending on this order');
}

// The person's approval PIN, checked on the server. Wrong tries are counted and lock the PIN
// for longer each time; nothing is approved on a wrong PIN.
//   owner  whose PIN it is, when a manager types it at somebody else's device (the waiter's tablet).
//          The wrong tries made there are counted apart, so they never lock the manager's own screen.
async function verifyPin(user, pin, owner = user) {
  const own = owner.id === user.id;
  const key = own ? `pin:${user.id}` : `pin:${owner.id}:${user.id}`;
  const wait = loginLimiter.lockedFor(key);
  if (wait) throw new AppError(429, 'pin_locked', `Too many wrong PINs. Try again in ${wait > 90 ? `${Math.ceil(wait / 60)} minutes` : `${wait} seconds`}.`, { retryAfter: wait });
  const { rows } = await db.query('SELECT pin_hash FROM users WHERE id = $1', [owner.id]);
  if (!rows[0]?.pin_hash) throw new AppError(409, 'no_pin', own ? 'Set your approval PIN in Settings first' : `${nameFor(user, owner.name, owner.role)} has not set an approval PIN yet`);
  const ok = await bcrypt.compare(String(pin ?? ''), rows[0].pin_hash);
  if (!ok) {
    const locked = loginLimiter.fail(key);
    await audit(db, { restaurantId: user.restaurantId, userId: user.id, action: 'pin.failed', entity: 'user', entityId: owner.id }).catch(() => {});
    if (locked) throw new AppError(429, 'pin_locked', `Too many wrong PINs. Try again in ${locked > 90 ? `${Math.ceil(locked / 60)} minutes` : `${locked} seconds`}.`, { retryAfter: locked });
    throw new AppError(403, 'wrong_pin', `Wrong PIN. ${loginLimiter.left(key)} tries left.`);
  }
  loginLimiter.clear(key);
}

// Locks an order someone is about to bill. Its waiter may, and so may anyone who takes
// payments or manages every order.
async function lockForBilling(client, user, orderId, { paidToo = false } = {}) {
  const { rows } = await client.query(
    `SELECT * FROM orders WHERE id = $1 AND restaurant_id = $2 AND status NOT IN ${paidToo ? "('closed', 'cancelled', 'merged')" : SETTLED_SQL} FOR UPDATE`,
    [orderId, user.restaurantId]
  );
  if (!rows[0]) throw new AppError(404, 'no_order', 'This order is no longer open');
  // A waiter bills their own orders; the counter (cashier, manager) bills anyone's.
  const mine = rows[0].waiter_id === user.id;
  const counter = user.role !== 'waiter' && can(user, 'payments.collect');
  if (!mine && !counter && !can(user, 'orders.manage')) {
    throw new AppError(403, 'not_your_order', 'This order belongs to another waiter');
  }
  // Once its waiter closed the table, the bill is the counter's.
  if (rows[0].handed_over_at && user.role === 'waiter') throw new AppError(409, 'order_closed', CLOSED);
  return rows[0];
}

// discount.apply { orderId, type, value, reason } — within the person's own limit it applies at once.
// A value of 0 takes the discount off.
// discount.preview { orderId, type, value } — the bill with this discount, shown while it is being
// chosen: { subtotal, discount_amount, service_charge, taxable, tax_total, tax_lines, round_off,
// total, pct, limit }. pct is the discount as a share of the items; limit is the most this person
// may give without a manager. Changes nothing.
ws.on('discount.preview', async (user, payload) => {
  if (!can(user, 'bills.view')) throw new AppError(403, 'forbidden', 'Only staff who take payments see bills');
  const discount = readDiscount(payload);
  const order = await getOrder(db, user.restaurantId, Number(payload.orderId));
  if (!order) throw new AppError(404, 'no_order', 'This order is no longer open');
  const counter = user.role !== 'waiter' && can(user, 'payments.collect');
  if (order.waiter_id !== user.id && !counter && !can(user, 'orders.manage')) throw new AppError(403, 'not_your_order', 'This order belongs to another waiter');
  const { bill, pct, off } = withDiscount(order, payload.itemId, discount, await restaurantSettings(db, user.restaurantId));
  const { subtotal, discount_amount, item_discount, service_charge, taxable, tax_total, tax_lines, round_off, total } = bill;
  return { subtotal, discount_amount, item_discount, off, service_charge, taxable, tax_total, tax_lines, round_off, total, pct, limit: user.discountLimit };
});

ws.on('discount.apply', async (user, payload) => {
  const discount = readDiscount(payload);
  const reason = text(payload.reason, 200);
  if (discount.value > 0 && !reason && payload.pct === undefined) throw new AppError(400, 'no_reason', 'Choose a reason for the discount');
  const order = await db.tx(async (client) => {
    const row = await lockForBilling(client, user, payload.orderId);
    const before = await getOrder(client, user.restaurantId, row.id);
    const settings = await restaurantSettings(client, user.restaurantId);
    const itemId = payload.itemId ?? null;
    // all: every discount on the bill comes off, the dishes' own too ("Clear discounts").
    const all = payload.all === true && discount.value === 0;
    const { item, pct } = withDiscount(before, itemId, discount, settings);
    if (discount.value > 0 && pct > user.discountLimit) {
      throw new AppError(409, 'above_limit', `You can give up to ${user.discountLimit}%. Ask for manager approval for more.`, { limit: user.discountLimit });
    }
    await saveDiscount(client, before.id, item, discount, reason, user.id);
    if (all) await client.query(`UPDATE order_items SET discount_type = 'pct', discount_value = 0, discount_reason = NULL, discount_by = NULL WHERE order_id = $1`, [before.id]);
    const fresh = await refreshOrder(client, user.restaurantId, before.id);
    const old = item ?? before;
    await audit(client, {
      restaurantId: user.restaurantId,
      userId: user.id,
      action: 'discount.apply',
      entity: 'order',
      entityId: before.id,
      old: { type: old.discount_type, value: old.discount_value, pct: before.discount_pct, total: before.total },
      new: { type: discount.type, value: discount.value, pct: fresh.discount_pct, amount: fresh.discount_amount, total: fresh.total, item: item?.name_snapshot, itemId: item?.id, all: all || undefined },
      reason,
      refs: { order_id: before.id, table_id: before.table_id || undefined },
    });
    return fresh;
  });
  await publishOrder(order);
  return order;
});

// What taking qty of a dish off an order does to its bill: what the dish comes to, and the bill's
// total before and after.
function withoutPart(order, item, qty, settings) {
  const rest = order.items.flatMap((i) => (i.id !== item.id ? [i] : qty < i.qty ? [{ ...i, qty: i.qty - qty, discount_value: i.discount_type === 'amount' ? money((i.discount_value * (i.qty - qty)) / i.qty) : i.discount_value }] : []));
  return { amount: money(qty * item.unit_price), total_before: order.total, total_after: billFor({ ...order, items: rest }, settings).total };
}

// approval.preview { orderId, itemId, qty } — what a cancel of qty of the dish would do to the bill,
// shown while it is being asked for: { amount, total_before, total_after }. Changes nothing. Only
// for people who may see bills; anyone else gets no amounts.
ws.on('approval.preview', async (user, payload) => {
  const order = await getOrder(db, user.restaurantId, Number(payload.orderId));
  if (!order) throw new AppError(404, 'no_order', 'This order is no longer open');
  checkOwner(user, order.waiter_id);
  const item = order.items.find((i) => i.id === Number(payload.itemId));
  if (!item) throw new AppError(404, 'no_item', 'That item is not on this order');
  const qty = payload.qty == null ? item.qty : Number(payload.qty);
  if (!Number.isInteger(qty) || qty < 1 || qty > item.qty) throw new AppError(400, 'bad_qty', `Choose 1 to ${item.qty}`);
  if (!can(user, 'bills.view')) return { amount: null, total_before: null, total_after: null };
  return withoutPart(order, item, qty, await restaurantSettings(db, user.restaurantId));
});

// approval.request { type: 'discount' | 'cancel' | 'refund', orderId, itemId?, payload }
//   discount  payload { type, value, reason }: more than the person may give alone
//   cancel    payload { reason, qty? }: a dish the kitchen has started; qty takes off only part of
//             it (all of it when left out). If it was already served this becomes a "void", which
//             the manager sees as its own kind of request.
//   refund    payload { amount, method, reason }: money back on a paid bill
ws.on('approval.request', async (user, payload) => {
  let type = payload.type;
  if (!['discount', 'cancel', 'void', 'refund'].includes(type)) throw new AppError(400, 'bad_type', 'Unknown request');
  const reason = text(payload.payload?.reason, 200);
  const settings = await restaurantSettings(db, user.restaurantId);

  const { order, approvalId } = await db.tx(async (client) => {
    const row = type === 'refund'
      ? await lockForBilling(client, user, payload.orderId, { paidToo: true })
      : await lockOwnOrder(client, user, payload.orderId).catch(async (err) => {
          // A cashier is not the order's waiter but may still ask for a discount on its bill.
          if (err.code === 'not_your_order' && type === 'discount') return lockForBilling(client, user, payload.orderId);
          throw err;
        });
    const before = await getOrder(client, user.restaurantId, row.id);
    let itemId = null;
    let details;

    if (type === 'discount') {
      const discount = readDiscount(payload.payload);
      if (!reason) throw new AppError(400, 'no_reason', 'Give a reason for the discount');
      const { item, bill: then, off, of, pct } = withDiscount(before, payload.itemId ?? null, discount, settings);
      if (pct <= user.discountLimit) throw new AppError(409, 'within_limit', `${discount.type === 'pct' ? `${discount.value}%` : `₹${discount.value}`} is within your limit. Apply it directly.`);
      // What the manager is shown: the bill as it is, the change asked for, and the bill after it.
      // subtotal: what the discount is taken from (before tax), so "20% of ₹380 = ₹76" adds up.
      if (item) {
        itemId = item.id;
        details = { type: discount.type, value: discount.value, pct: discountPct(discount.type, discount.value, of), reason, item: item.name_snapshot, amount: off, subtotal: of, total_before: before.total, total_after: then.total };
      } else {
        const now = billFor({ ...before, discount_type: 'pct', discount_value: 0 }, settings);
        details = { type: discount.type, value: discount.value, pct: discountPct(discount.type, discount.value, of), reason, amount: off, subtotal: of, total_before: now.total, total_after: then.total };
      }
    } else if (type === 'refund') {
      need(user, 'payments.collect');
      if (!reason) throw new AppError(400, 'no_reason', 'Give a reason for the refund');
      const amount = money(payload.payload?.amount);
      const left = refundable(before);
      if (!(amount > 0) || amount > left) throw new AppError(400, 'bad_amount', `Up to ₹${left} can be refunded on this bill`);
      details = { amount, method: text(payload.payload?.method, 20) || 'cash', reason, paid: before.paid_total };
    } else {
      if (!reason) throw new AppError(400, 'no_reason', 'Give a reason for the cancel');
      const item = before.items.find((i) => i.id === Number(payload.itemId));
      if (!item) throw new AppError(404, 'no_item', 'That item is not on this order');
      if (!['preparing', 'ready', 'delivered'].includes(item.status)) {
        throw new AppError(409, 'not_needed', 'This item can still be removed without a manager');
      }
      // How many of the dish: all of it, unless fewer are asked for (2 of 3 Butter Naan).
      const asked = payload.payload?.qty;
      const qty = asked == null ? item.qty : Number(asked);
      if (!Number.isInteger(qty) || qty < 1 || qty > item.qty) throw new AppError(400, 'bad_qty', `Choose 1 to ${item.qty}`);
      itemId = item.id;
      type = item.status === 'delivered' ? 'void' : 'cancel';
      details = { reason, item_status: item.status, qty, of: item.qty, ...withoutPart(before, item, qty, settings) };
    }

    const waiting = await client.query(
      `SELECT 1 FROM approvals
        WHERE order_id = $1 AND type = $2 AND status = 'pending' AND order_item_id IS NOT DISTINCT FROM $3::int`,
      [before.id, type, itemId]
    );
    if (waiting.rows[0]) throw new AppError(409, 'already_requested', 'This is already waiting for a manager');

    const inserted = await client.query(
      `INSERT INTO approvals (restaurant_id, order_id, order_item_id, type, requested_by, payload)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
      [user.restaurantId, before.id, itemId, type, user.id, JSON.stringify(details)]
    );
    await audit(client, {
      restaurantId: user.restaurantId,
      userId: user.id,
      action: `${type}.request`,
      entity: 'order',
      entityId: before.id,
      new: { ...details, itemId: itemId || undefined },
      reason,
      refs: { order_id: before.id, table_id: before.table_id || undefined, approval_id: inserted.rows[0].id },
    });
    return { order: await getOrder(client, user.restaurantId, before.id), approvalId: inserted.rows[0].id };
  });

  const approval = await getApproval(db, user.restaurantId, approvalId);
  await publishOrder(order); // the order now carries the pending request (the chef sees "cancel requested")
  ws.toEach(user.restaurantId, 'approval.requested', approval, (u, a) => (can(u, 'approvals.decide') || u.id === user.id ? approvalFor(u, a) : null));
  return approval;
});

// What can still be given back on a bill: what was paid, less what was already refunded.
function refundable(order) {
  const sum = (kind) => order.payments.filter((p) => p.kind === kind && p.status === 'successful').reduce((a, p) => a + p.amount, 0);
  return Math.max(0, money(sum('payment') - sum('refund')));
}

async function insertRefund(client, user, order, { amount, method, reason }, approvalId) {
  const left = refundable(order);
  if (!(amount > 0) || amount > left) throw new AppError(409, 'bad_amount', `Up to ₹${left} can be refunded on this bill`);
  const inserted = await client.query(
    `INSERT INTO payments (restaurant_id, order_id, kind, method, amount, note, created_by)
     VALUES ($1, $2, 'refund', $3, $4, $5, $6) RETURNING id`,
    [user.restaurantId, order.id, method || 'cash', amount, reason, user.id]
  );
  await audit(client, {
    restaurantId: user.restaurantId,
    userId: user.id,
    action: 'payment.refund',
    entity: 'order',
    entityId: order.id,
    old: { refundable: left },
    new: { amount, method: method || 'cash' },
    reason,
    refs: { order_id: order.id, payment_id: inserted.rows[0].id, approval_id: approvalId || undefined },
  });
}

// approval.decide { approvalId, approve, pin?, reason?, override? } — for people who may decide
// approvals. Approving needs their PIN. For a discount the approver may change what is given:
// override { type, value }.
//   by   the id of a manager who types their PIN at the device of the person who asked: the request is
//        approved in the manager's name, exactly as it was asked for. (A manager says no on their own screen.)
ws.on('approval.decide', async (user, payload) => {
  const visit = payload.by != null && Number(payload.by) !== user.id;
  const approve = payload.approve === true;
  const decider = visit ? await visitingManager(user, payload) : user;
  need(decider, 'approvals.decide');
  if (approve) await verifyPin(user, payload.pin, decider);

  const { order, approvalId } = await db.tx(async (client) => {
    const found = await client.query(
      `SELECT * FROM approvals WHERE id = $1 AND restaurant_id = $2 AND status = 'pending' FOR UPDATE`,
      [payload.approvalId, user.restaurantId]
    );
    const approval = found.rows[0];
    if (!approval) throw new AppError(409, 'already_decided', 'This request was already decided');
    await client.query('SELECT id FROM orders WHERE id = $1 FOR UPDATE', [approval.order_id]);
    const before = await getOrder(client, user.restaurantId, approval.order_id);
    const decision = text(payload.reason, 200);
    const result = {};

    if (approve && approval.type === 'discount') {
      const given = payload.override && !visit ? readDiscount(payload.override) : { type: approval.payload.type || 'pct', value: approval.payload.value ?? approval.payload.pct };
      // Refuses a dish that has left the bill, and an amount larger than it is taken from.
      const { item } = withDiscount(before, approval.order_item_id, given, await restaurantSettings(client, user.restaurantId));
      await saveDiscount(client, approval.order_id, item, given, approval.payload.reason || decision, approval.requested_by);
      result.given = given;
    }
    if (approve && (approval.type === 'cancel' || approval.type === 'void')) {
      const item = before.items.find((i) => i.id === approval.order_item_id);
      const part = Number(approval.payload.qty);
      if (item && part > 0 && part < item.qty && ['preparing', 'ready', 'delivered'].includes(item.status)) {
        // Part of the dish: the rest stays on the order as it was, and the part taken off becomes a
        // cancelled line of its own, so the order still shows what was cancelled.
        // A discount of so many rupees on the dish shrinks with what is left of it.
        await client.query(
          `UPDATE order_items SET discount_value = CASE WHEN discount_type = 'amount' THEN round(discount_value * (qty - $2) / qty, 2) ELSE discount_value END,
                                  qty = qty - $2, updated_at = now() WHERE id = $1`,
          [item.id, part]
        );
        await client.query(
          `INSERT INTO order_items (order_id, menu_item_id, name_snapshot, veg, size, qty, unit_price, customisations, note, allergy_note,
                                    status, tax_rate, tax_mode, addons, terminal_id, terminal_ids, kot_id, started_at, ready_at, delivered_at,
                                    ready_by, delivered_by, created_at)
           SELECT order_id, menu_item_id, name_snapshot, veg, size, $2, unit_price, customisations, note, allergy_note,
                  'cancelled', tax_rate, tax_mode, addons, terminal_id, terminal_ids, kot_id, started_at, ready_at, delivered_at,
                  ready_by, delivered_by, created_at
             FROM order_items WHERE id = $1`,
          [item.id, part]
        );
      } else {
        await client.query(
          `UPDATE order_items SET status = 'cancelled', updated_at = now()
            WHERE id = $1 AND status IN ('preparing', 'ready', 'delivered')`,
          [approval.order_item_id]
        );
      }
    }
    if (approve && approval.type === 'refund') {
      await insertRefund(client, decider, before, approval.payload, approval.id);
    }
    await client.query(
      `UPDATE approvals
          SET status = $2, decided_by = $3, decided_at = now(), payload = payload || $4::jsonb
        WHERE id = $1`,
      [approval.id, approve ? 'approved' : 'rejected', decider.id, JSON.stringify({ ...(decision ? { decision_reason: decision } : {}), ...result })]
    );
    const fresh = await refreshOrder(client, user.restaurantId, approval.order_id);
    await audit(client, {
      restaurantId: user.restaurantId,
      userId: decider.id,
      action: `${approval.type}.${approve ? 'approved' : 'rejected'}`,
      entity: 'order',
      entityId: approval.order_id,
      old: { total: before.total, discount_type: before.discount_type, discount_value: before.discount_value },
      new: { ...approval.payload, ...result, total: fresh.total, itemId: approval.order_item_id || undefined, requestedBy: approval.requested_by, decision_reason: decision || undefined, on_device_of: visit ? user.name : undefined },
      reason: decision || approval.payload.reason || null,
      refs: { order_id: approval.order_id, table_id: before.table_id || undefined, approval_id: approval.id },
    });
    return { order: fresh, approvalId: approval.id };
  });

  const approval = await getApproval(db, user.restaurantId, approvalId);
  await publishOrder(order);
  // The person who asked hears at once; so does every approver's screen, to clear the inbox.
  ws.toEach(user.restaurantId, 'approval.decided', approval, (u, a) => (can(u, 'approvals.decide') || u.id === a.requested_by ? approvalFor(u, a) : null));
  return approval;
});

// The manager named in `by`, who may only answer a request of the person signed in at this device.
async function visitingManager(user, payload) {
  if (payload.approve !== true) throw new AppError(400, 'approve_only', 'A manager declines a request on their own screen');
  const { rows } = await db.query('SELECT requested_by, status FROM approvals WHERE id = $1 AND restaurant_id = $2', [Number(payload.approvalId), user.restaurantId]);
  if (rows[0]?.status !== 'pending') throw new AppError(409, 'already_decided', 'This request was already decided');
  if (rows[0].requested_by !== user.id) throw new AppError(403, 'not_your_request', 'This request was made on another device');
  const person = (await db.query('SELECT * FROM users WHERE id = $1 AND restaurant_id = $2 AND active', [Number(payload.by), user.restaurantId])).rows[0];
  if (!person) throw new AppError(404, 'no_manager', 'Choose the manager who approves this');
  return { id: person.id, restaurantId: user.restaurantId, name: person.name, role: person.role, perms: permissionsOf(person) };
}

// approval.deciders {} — who can approve a request right here by typing their PIN: everyone who may
// decide requests and has set one, the people with a screen open first.
ws.on('approval.deciders', async (user) => {
  if (user.role === 'chef') throw new AppError(403, 'forbidden', 'Your role cannot do this');
  const { rows } = await db.query('SELECT * FROM users WHERE restaurant_id = $1 AND active AND pin_hash IS NOT NULL AND id <> $2 ORDER BY name', [user.restaurantId, user.id]);
  const here = ws.onlineUsers(user.restaurantId);
  const people = rows
    .filter((p) => can({ perms: permissionsOf(p) }, 'approvals.decide'))
    .map((p) => ({ id: p.id, name: nameFor(user, p.name, p.role), role: p.role, online: here.has(p.id) }));
  return { people: [...people.filter((p) => p.online), ...people.filter((p) => !p.online)] };
});

// approval.withdraw { approvalId } — the person who asked takes a request back before it is answered.
ws.on('approval.withdraw', async (user, payload) => {
  const { order, approvalId } = await db.tx(async (client) => {
    const found = await client.query(`SELECT * FROM approvals WHERE id = $1 AND restaurant_id = $2 AND status = 'pending' FOR UPDATE`, [Number(payload.approvalId), user.restaurantId]);
    const approval = found.rows[0];
    if (!approval) throw new AppError(409, 'already_decided', 'This request was already decided');
    if (approval.requested_by !== user.id) throw new AppError(403, 'not_your_request', 'Only the person who asked can take a request back');
    await client.query(`UPDATE approvals SET status = 'withdrawn', decided_at = now() WHERE id = $1`, [approval.id]);
    await audit(client, {
      restaurantId: user.restaurantId,
      userId: user.id,
      action: `${approval.type}.withdrawn`,
      entity: 'order',
      entityId: approval.order_id,
      new: { ...approval.payload, itemId: approval.order_item_id || undefined },
      refs: { order_id: approval.order_id, approval_id: approval.id },
    });
    return { order: await getOrder(client, user.restaurantId, approval.order_id), approvalId: approval.id };
  });
  const approval = await getApproval(db, user.restaurantId, approvalId);
  await publishOrder(order);
  ws.toEach(user.restaurantId, 'approval.decided', approval, (u, a) => (can(u, 'approvals.decide') || u.id === a.requested_by ? approvalFor(u, a) : null));
  return approval;
});

// bill.request { orderId } — the meal is over: the bill is wanted. Only when every dish is served,
// removed, unavailable or cancelled. The order joins the payment queue.
// ("table.close" is the same action under the name older apps use.)
async function requestBill(user, payload) {
  const order = await db.tx(async (client) => {
    const row = await lockOwnOrder(client, user, payload.orderId);
    const current = await getOrder(client, user.restaurantId, row.id);
    checkBillable(current);
    if (!current.bill_requested_at) {
      await client.query(
        'UPDATE orders SET bill_requested_at = now(), bill_requested_by = $1, at_counter = $2 WHERE id = $3',
        [user.id, !can(user, 'payments.collect'), current.id]
      );
      await audit(client, {
        restaurantId: user.restaurantId,
        userId: user.id,
        action: 'bill.request',
        entity: 'order',
        entityId: current.id,
        new: { total: current.total },
        refs: { order_id: current.id, table_id: current.table_id || undefined },
      });
    }
    if (current.table_id) await client.query(`UPDATE tables SET status = 'needs_payment' WHERE id = $1`, [current.table_id]);
    return getOrder(client, user.restaurantId, current.id);
  });
  await publishOrder(order);
  return order;
}
ws.on('bill.request', requestBill);
ws.on('table.close', requestBill);

// Records one payment on a bill. When the bill is fully paid the order becomes Paid; a table
// order then waits for "Close table", anything else is finished at once.
async function addPayment(client, user, orderId, { method, amount, received, reference, note, status, clientId, close }) {
  const settings = await restaurantSettings(client, user.restaurantId);
  if (!settings.payment_methods.includes(method)) throw new AppError(400, 'bad_method', 'Choose a payment method');
  const row = await lockForBilling(client, user, orderId);
  if (!can(user, 'payments.collect')) {
    throw new AppError(403, 'no_payment_permission', user.role === 'waiter' ? 'You cannot take payments. Send the bill to the manager.' : 'You do not have permission to take payments');
  }

  // The same payment sent twice (a retry after a lost answer) is recorded once.
  if (clientId) {
    const again = await client.query('SELECT 1 FROM payments WHERE restaurant_id = $1 AND client_id = $2', [user.restaurantId, clientId]);
    if (again.rows[0]) return getOrder(client, user.restaurantId, orderId);
  }

  const current = await getOrder(client, user.restaurantId, row.id);
  checkBillable(current);
  const due = amountDue(current);
  const pay = amount === undefined || amount === null ? due : money(amount);
  if (due > 0 && !(pay > 0)) throw new AppError(400, 'bad_amount', 'Enter the amount paid');
  if (pay > due) throw new AppError(400, 'overpaid', `Only ₹${due} is left to pay on this bill`);
  const failed = status === 'failed';

  let cash = null;
  let change = null;
  if (method === 'cash' && received !== undefined && received !== null && !failed) {
    cash = money(received);
    if (cash < pay) throw new AppError(400, 'short_cash', `₹${cash} received is less than ₹${pay}`);
    change = money(cash - pay);
  }

  let paymentId = null;
  if (pay > 0) {
    const inserted = await client.query(
      `INSERT INTO payments (restaurant_id, order_id, method, amount, status, reference, received, change_due, note, client_id, created_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11) RETURNING id`,
      [user.restaurantId, current.id, method, pay, failed ? 'failed' : 'successful', text(reference, 60), cash, change, text(note, 200), clientId || null, user.id]
    );
    paymentId = inserted.rows[0].id;
  }
  await audit(client, {
    restaurantId: user.restaurantId,
    userId: user.id,
    action: failed ? 'payment.failed' : 'payment.mark',
    entity: 'order',
    entityId: current.id,
    new: { method, amount: pay, total: current.total, due_before: due, reference: text(reference, 60) || undefined },
    refs: { order_id: current.id, table_id: current.table_id || undefined, payment_id: paymentId || undefined },
  });
  // A failed or cancelled attempt is on record, and the bill stays exactly as it was.
  if (failed) return getOrder(client, user.restaurantId, current.id);

  const paidTotal = money(current.paid_total + pay);
  const settled = paidTotal >= current.total;
  if (!settled) {
    await client.query('UPDATE orders SET paid_total = $1 WHERE id = $2', [paidTotal, current.id]);
    return getOrder(client, user.restaurantId, current.id);
  }

  const methods = new Set([...current.payments.filter((p) => p.kind === 'payment' && p.status === 'successful').map((p) => p.method), ...(pay > 0 ? [method] : [])]);
  const summary = methods.size > 1 ? 'split' : [...methods][0] || method;
  // A table order stays "Paid" until the table is closed; delivery and takeaway are finished now,
  // and so is an order whose waiter already closed the table (it may hold new guests by now).
  const handedOver = !!current.handed_over_at;
  const done = !current.table_id || close === true || handedOver;
  await client.query(
    `UPDATE orders
        SET paid_total = $1, payment_method = $2, paid_at = now(), settled_by = $3, at_counter = false,
            status = $4, closed_at = CASE WHEN $5 THEN now() ELSE NULL END
      WHERE id = $6`,
    [paidTotal, summary, user.id, done ? 'closed' : 'paid', done, current.id]
  );
  if (current.table_id && !handedOver) {
    if (done) await releaseTable(client, current.table_id);
    else await client.query(`UPDATE tables SET status = 'paid' WHERE id = $1`, [current.table_id]);
  }
  return getOrder(client, user.restaurantId, current.id);
}

// The tables to announce after an order's table may have been given back.
async function tablesAround(order) {
  if (!order.table_id) return [];
  const { rows } = await db.query('SELECT parent_table_id FROM tables WHERE id = $1', [order.table_id]);
  return [order.table_id, rows[0]?.parent_table_id];
}

// payment.add { orderId, method, amount?, received?, reference?, note?, status?, close? }
//   amount    leave out to pay everything that is due; a smaller amount is one part of a split payment
//   received  cash handed over: the change is worked out and saved
//   status    'failed' records an attempt that did not go through (the bill is not touched)
//   close     true closes the table as soon as the bill is fully paid
ws.on('payment.add', async (user, payload, actionId) => {
  const order = await db.tx((client) => addPayment(client, user, payload.orderId, { ...payload, clientId: actionId }));
  await publishOrder(order, { tables: await tablesAround(order) });
  return order;
});

// payment.mark { orderId, method } — older apps: pay everything by one method and close the table.
// 'counter' hands the bill to the manager's counter, which is now "ask for the bill".
ws.on('payment.mark', async (user, payload, actionId) => {
  if (payload.method === 'counter') return requestBill(user, payload);
  const order = await db.tx((client) => addPayment(client, user, payload.orderId, { method: payload.method, clientId: actionId, close: true }));
  await publishOrder(order, { tables: await tablesAround(order) });
  return order;
});

// order.close { orderId } — "Close table": the bill is paid and the guests have left.
ws.on('order.close', async (user, payload) => {
  const { order, tables } = await db.tx(async (client) => {
    const { rows } = await client.query(
      `SELECT * FROM orders WHERE id = $1 AND restaurant_id = $2 AND status NOT IN ('closed', 'cancelled', 'merged') FOR UPDATE`,
      [payload.orderId, user.restaurantId]
    );
    const row = rows[0];
    if (!row) throw new AppError(404, 'no_order', 'This order is already closed');
    if (row.waiter_id !== user.id && !can(user, 'payments.collect')) checkOwner(user, row.waiter_id);
    if (!can(user, 'tables.close')) throw new AppError(403, 'forbidden', 'A manager or cashier closes this table');
    if (row.status !== 'paid') throw new AppError(409, 'not_paid', 'The table can be closed after the bill is paid');
    await client.query(`UPDATE orders SET status = 'closed', closed_at = now() WHERE id = $1`, [row.id]);
    const freed = row.table_id ? await releaseTable(client, row.table_id) : [];
    await audit(client, {
      restaurantId: user.restaurantId,
      userId: user.id,
      action: 'table.close',
      entity: 'order',
      entityId: row.id,
      refs: { order_id: row.id, table_id: row.table_id || undefined },
    });
    return { order: await getOrder(client, user.restaurantId, row.id), tables: freed };
  });
  await publishOrder(order, { tables });
  return order;
});

// order.handover { orderId } — "Close Table" by a waiter who does not take payment: every dish is
// served, so the bill goes to the counter and the table is free at once for the next guests.
// From then on the order is locked; only a manager can reopen it (order.reopen) while its table
// is still free. A takeaway or delivery order goes to the counter the same way ("Close Order").
//   customerName, customerPhone   who pays it later, when the waiter knows ("Pay later" on the tablet)
ws.on('order.handover', async (user, payload) => {
  if (!can(user, 'tables.close')) throw new AppError(403, 'forbidden', 'A manager or cashier closes this table');
  const { order, tables } = await db.tx(async (client) => {
    const row = await lockOwnOrder(client, user, payload.orderId);
    const current = await getOrder(client, user.restaurantId, row.id);
    checkBillable(current);
    await client.query(
      `UPDATE orders
          SET handed_over_at = now(), handed_over_by = $1, at_counter = true,
              bill_requested_at = COALESCE(bill_requested_at, now()), bill_requested_by = COALESCE(bill_requested_by, $1),
              customer_name = COALESCE($3, customer_name), customer_phone = COALESCE($4, customer_phone)
        WHERE id = $2`,
      [user.id, current.id, text(payload.customerName, 80), text(payload.customerPhone, 20)]
    );
    const freed = current.table_id ? await releaseTable(client, current.table_id) : [];
    await audit(client, {
      restaurantId: user.restaurantId,
      userId: user.id,
      action: 'table.handover',
      entity: 'order',
      entityId: current.id,
      new: { total: current.total },
      refs: { order_id: current.id, table_id: current.table_id || undefined },
    });
    return { order: await getOrder(client, user.restaurantId, current.id), tables: freed };
  });
  await publishOrder(order, { tables });
  return order;
});

// order.reopen { orderId } — a manager puts back a table its waiter closed: the order returns to its
// table, unlocked, so the waiter can add dishes, and leaves the payment queue until the table is
// closed again. Only while the bill is unpaid and the table is still free: no guests seated and
// no newer order on it since the closing.
ws.on('order.reopen', async (user, payload) => {
  need(user, 'orders.manage');
  const { order, tables } = await db.tx(async (client) => {
    const { rows } = await client.query(
      `SELECT * FROM orders WHERE id = $1 AND restaurant_id = $2 AND handed_over_at IS NOT NULL AND status NOT IN ${SETTLED_SQL} FOR UPDATE`,
      [payload.orderId, user.restaurantId]
    );
    const row = rows[0];
    if (!row) throw new AppError(409, 'not_closed', 'Only a closed table whose bill is not paid yet can be reopened');
    const touched = [];
    if (row.table_id) {
      const table = (await client.query('SELECT * FROM tables WHERE id = $1 FOR UPDATE', [row.table_id])).rows[0];
      if (!table || table.archived || !table.active) {
        throw new AppError(409, 'table_gone', `${table?.label ?? 'This table'} is no longer in use. Put the extra dishes on a new order.`);
      }
      const newer = await client.query('SELECT 1 FROM orders WHERE table_id = $1 AND id <> $2 AND created_at > $3 LIMIT 1', [table.id, row.id, row.handed_over_at]);
      if (newer.rows[0] || table.status !== 'free' || table.locked_by || table.joined_to_id) {
        throw new AppError(409, 'table_taken', `${table.label} has new guests since it was closed. Put the extra dishes on a new order.`);
      }
      // The table carries on where it was when it was closed (served), held by the order's waiter.
      await client.query('UPDATE tables SET status = $1, locked_by = $2, locked_at = now() WHERE id = $3', [TABLE_STATUS[row.status] || 'all_delivered', row.waiter_id, table.id]);
      touched.push(table.id);
    }
    await client.query(
      `UPDATE orders
          SET handed_over_at = NULL, handed_over_by = NULL, at_counter = false, bill_requested_at = NULL, bill_requested_by = NULL
        WHERE id = $1`,
      [row.id]
    );
    await audit(client, {
      restaurantId: user.restaurantId,
      userId: user.id,
      action: 'order.reopen',
      entity: 'order',
      entityId: row.id,
      old: { closed_at: row.handed_over_at, closed_by: row.handed_over_by },
      refs: { order_id: row.id, table_id: row.table_id || undefined },
    });
    return { order: await getOrder(client, user.restaurantId, row.id), tables: touched };
  });
  await publishOrder(order, { tables });
  return order;
});

// payment.refund { orderId, amount, method, reason, pin } — money back on a paid bill, by someone
// allowed to refund, confirmed with their PIN. The bill itself and its payments are never erased.
ws.on('payment.refund', async (user, payload) => {
  need(user, 'refunds.issue');
  const reason = text(payload.reason, 200);
  if (!reason) throw new AppError(400, 'no_reason', 'Give a reason for the refund');
  await verifyPin(user, payload.pin);
  const order = await db.tx(async (client) => {
    await client.query('SELECT id FROM orders WHERE id = $1 AND restaurant_id = $2 FOR UPDATE', [payload.orderId, user.restaurantId]);
    const current = await getOrder(client, user.restaurantId, Number(payload.orderId));
    if (!current || !current.paid_at) throw new AppError(409, 'not_paid', 'Only a paid bill can be refunded');
    await insertRefund(client, user, current, { amount: money(payload.amount), method: text(payload.method, 20), reason });
    return getOrder(client, user.restaurantId, current.id);
  });
  await publishOrder(order);
  return order;
});

module.exports = { verifyPin, checkBillable, DEAD };
