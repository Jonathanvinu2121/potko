import { useState } from 'react';
import { Linking, Pressable, ScrollView, View } from 'react-native';
import { useTheme } from '../../src/theme';
import { useLive } from '../../src/store/live';
import { useConnection, send } from '../../src/lib/ws';
import { toast } from '../../src/store/toast';
import { orderLabel, plural } from '../../src/lib/format';
import { isOpen, readyItems } from '../../src/lib/orders';
import { useNow, minutesSince } from '../../src/lib/useNow';
import { Screen } from '../../src/components/Screen';
import { AppHeader } from '../../src/components/AppHeader';
import { Txt } from '../../src/components/Txt';
import { Glyph } from '../../src/components/Glyph';
import { Chip } from '../../src/components/Chip';
import { Button } from '../../src/components/Button';
import { IconTile } from '../../src/components/Kit';
import { Age } from '../../src/components/TimerChip';
import { VegMark } from '../../src/components/VegMark';
import { EmptyState } from '../../src/components/EmptyState';
import { Why } from '../../src/components/Feedback';
import { dishName, extrasOf } from '../../src/components/OrderLines';

// How long a dish may wait at the pass before its order counts as waiting long.
const LATE = 10;

// The filters over the queue: by kind of order, and the orders whose dishes have waited long.
const FILTERS = [
  ['all', 'All', () => true],
  ['dine_in', 'Dine-in', (o) => o.type === 'dine_in'],
  ['takeaway', 'Takeaway', (o) => o.type === 'takeaway'],
  ['delivery', 'Delivery', (o) => o.type === 'delivery'],
  ['late', `Waiting ${LATE}m+`, (o, wait) => wait >= LATE],
];

const GLYPH = { dine_in: 'cutlery', delivery: 'scooter', takeaway: 'bag-heart' };

// A round tick, 26 across: orange with a white check when chosen, an empty grey ring when not.
function Tick({ on }) {
  const t = useTheme();
  return (
    <View
      style={[
        { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
        on ? { backgroundColor: t.c.primary } : { borderWidth: 2, borderColor: t.c.headSoft, backgroundColor: t.c.card },
      ]}
    >
      {on ? <Glyph name="check" size={14} color="onPrimary" stroke={3} /> : null}
    </View>
  );
}

// Every dish the kitchen has finished, by order, oldest first. Tick dishes, or "Select all" on an
// order, and Mark served delivers them all at once.
export default function Ready() {
  const t = useTheme();
  const orders = useLive((s) => s.orders);
  const online = useConnection((s) => s.status) === 'online';
  const now = useNow();
  const [picked, setPicked] = useState([]); // ids of the selected dishes
  const [filter, setFilter] = useState('all');
  const [busy, setBusy] = useState(false);

  // Each order's ready dishes and how long the first of them has waited.
  const all = orders
    .filter(isOpen)
    .map((order) => {
      const items = readyItems(order);
      const since = items.map((i) => i.ready_at || i.updated_at).filter(Boolean).sort()[0] ?? order.updated_at;
      return { order, items, since, wait: minutesSince(since, now) };
    })
    .filter((g) => g.items.length > 0)
    .sort((a, b) => new Date(a.since) - new Date(b.since));
  const test = FILTERS.find((f) => f[0] === filter)?.[2] ?? FILTERS[0][2];
  const groups = all.filter((g) => test(g.order, g.wait));
  const readyIds = all.flatMap((g) => g.items.map((i) => i.id));
  // A dish delivered from another screen may still be in the selection: only count what is still ready.
  const selected = picked.filter((id) => readyIds.includes(id));
  // Counted in servings, like every other count of items (2× Spring Roll is 2 items).
  const servings = (list) => list.reduce((n, i) => n + i.qty, 0);
  const chosen = all.flatMap((g) => g.items).filter((i) => selected.includes(i.id));

  const toggle = (id) => setPicked((list) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]));
  const setGroup = (items, on) =>
    setPicked((list) => {
      const ids = items.map((i) => i.id);
      return on ? [...new Set([...list, ...ids])] : list.filter((x) => !ids.includes(x));
    });

  const deliver = async () => {
    setBusy(true);
    try {
      const n = servings(chosen);
      await send('waiter.deliver', { itemIds: selected });
      setPicked([]);
      toast(`${n} ${n === 1 ? 'item' : 'items'} served`, { tone: 'success' });
    } catch (err) {
      toast(err.message, { icon: 'alert-circle-outline', tone: 'error', duration: 4000 });
    } finally {
      setBusy(false);
    }
  };

  const card = ({ order, items, since }) => {
    const on = (id) => selected.includes(id);
    const allOn = items.every((i) => on(i.id));
    const someOn = items.some((i) => on(i.id));
    const dineIn = order.type === 'dine_in';
    const car = order.car_number;
    const sub = dineIn
      ? [order.area_name, order.guests ? plural(order.guests, 'guest') : null]
      : [car ? 'In-car' : null, order.type === 'delivery' ? order.delivery_address : null, car && order.customer_name ? order.customer_name : null];
    const phone = !dineIn && order.customer_phone ? order.customer_phone : null;
    return (
      <View
        key={order.id}
        style={[
          { borderRadius: 20, backgroundColor: t.c.card, overflow: 'hidden' },
          someOn ? { borderWidth: 2, borderColor: t.c.primary } : t.edge,
          t.name === 'light' ? { boxShadow: '0px 6px 18px rgba(24, 24, 27, 0.06)' } : null,
          t.outline,
        ]}
      >
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12, padding: someOn ? 15 : 16 }}>
          <IconTile glyph={car ? 'car' : GLYPH[order.type]} size={44} radius={12} glyphSize={22} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: 8 }}>
              <Txt size={16} weight={600} accessibilityRole="header" style={{ flexShrink: 1 }}>
                {orderLabel(order)}
              </Txt>
              <Txt size={13} weight={600} color="textSecondary" tabular>
                Order #{order.number}
              </Txt>
            </View>
            {sub.some(Boolean) ? (
              <Txt size={13} weight={500} color="textSecondary" numberOfLines={1} style={{ marginTop: 2 }}>
                {sub.filter(Boolean).join(' · ')}
              </Txt>
            ) : null}
          </View>
          {phone ? (
            <Pressable
              onPress={() => Linking.openURL(`tel:${phone}`)}
              hitSlop={4}
              accessibilityRole="button"
              accessibilityLabel={`Call ${order.customer_name || 'the guest'}`}
              style={({ pressed }) => [{ width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: pressed ? t.c.fill : t.c.card }, t.edge, t.outline]}
            >
              <Glyph name="phone" size={16} color="text" />
            </Pressable>
          ) : null}
          <Age since={since} now={now} warnAt={LATE} />
        </View>

        <Pressable
          onPress={() => setGroup(items, !allOn)}
          accessibilityRole="checkbox"
          accessibilityState={{ checked: allOn ? true : someOn ? 'mixed' : false }}
          aria-checked={allOn ? true : someOn ? 'mixed' : false}
          accessibilityLabel={`Select all ${plural(servings(items), 'dish', 'dishes')} of ${orderLabel(order)}`}
          style={({ pressed }) => ({
            flexDirection: 'row',
            alignItems: 'center',
            gap: 10,
            minHeight: 44,
            paddingHorizontal: someOn ? 15 : 16,
            backgroundColor: pressed ? t.c.fill : t.c.background,
            borderTopWidth: 1,
            borderBottomWidth: 1,
            borderColor: t.c.line,
          })}
        >
          <Txt size={12} weight={500} color="textSecondary" style={{ flex: 1 }}>
            {plural(servings(items), 'dish', 'dishes')} ready
          </Txt>
          <Txt size={13} weight={600} color={allOn ? 'link' : 'text'}>
            {allOn ? 'All selected' : 'Select all'}
          </Txt>
          <Tick on={allOn} />
        </Pressable>

        {items.map((item, i) => {
          const mine = on(item.id);
          const extras = extrasOf(item);
          return (
            <Pressable
              key={item.id}
              onPress={() => toggle(item.id)}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: mine }}
              aria-checked={mine}
              accessibilityLabel={`${item.qty} ${dishName(item)}${extras ? `, ${extras}` : ''}${item.allergy_note ? `, allergy: ${item.allergy_note}` : ''}`}
              style={({ pressed }) => ({
                flexDirection: 'row',
                alignItems: 'center',
                gap: 10,
                minHeight: 56,
                paddingVertical: 10,
                paddingHorizontal: someOn ? 15 : 16,
                backgroundColor: pressed ? t.c.fill : mine ? t.c.successWash : t.c.card,
                borderTopWidth: i > 0 ? 1 : 0,
                borderColor: t.c.line,
              })}
            >
              <Txt size={14} weight={600} color="textSecondary" tabular style={{ minWidth: 22 }}>
                {item.qty}×
              </Txt>
              <VegMark veg={item.veg} size={14} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Txt size={14} weight={600}>
                  {dishName(item)}
                </Txt>
                {extras ? (
                  <Txt size={12} weight={500} color="textSecondary">
                    {extras}
                  </Txt>
                ) : null}
                {item.allergy_note ? (
                  <View style={{ flexDirection: 'row', gap: 4 }}>
                    <Glyph name="alert" size={12} color="errorText" stroke={2.4} style={{ marginTop: 2 }} />
                    <Txt size={12} weight={600} color="errorText" style={{ flex: 1 }}>
                      Allergy: {item.allergy_note}
                    </Txt>
                  </View>
                ) : null}
              </View>
              <Tick on={mine} />
            </Pressable>
          );
        })}
      </View>
    );
  };

  const count = (f) => all.filter((g) => f[2](g.order, g.wait)).length;

  return (
    <Screen
      header={<AppHeader crumb="Ready" />}
      floating
      gap={12}
      footer={
        selected.length === 0 ? null : (
          <View>
            {!online ? <Why>Not connected. Buttons work again as soon as the connection is back.</Why> : null}
            <View style={[{ flexDirection: 'row', gap: 8, padding: 8, borderRadius: 20, backgroundColor: t.c.card }, t.edge, t.name === 'light' ? { boxShadow: '0px 12px 28px rgba(24, 24, 27, 0.16)' } : null, t.outline]}>
              <Button title="Cancel" variant="secondary" small disabled={busy} onPress={() => setPicked([])} style={{ paddingHorizontal: 20 }} />
              <Button title="Mark served" label={`Mark ${plural(servings(chosen), 'dish', 'dishes')} served`} icon="check" small loading={busy} disabled={!online} onPress={deliver} style={{ flex: 1 }} />
            </View>
          </View>
        )
      }
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Txt size={24} weight={600} accessibilityRole="header" style={{ flex: 1 }}>
          Ready to serve
        </Txt>
        {all.length > 0 ? (
          <Txt size={12} weight={500} color="textSecondary" tabular accessibilityLiveRegion="polite">
            {plural(servings(all.flatMap((g) => g.items)), 'dish', 'dishes')} · {plural(all.length, 'order')}
          </Txt>
        ) : null}
      </View>

      {all.length === 0 ? (
        <EmptyState art="dome" title="Nothing ready yet" text="Ready kitchen items will appear here as soon as they are prepared." />
      ) : (
        <>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -t.space.screen, flexGrow: 0 }} contentContainerStyle={{ gap: 8, paddingHorizontal: t.space.screen }}>
            {FILTERS.map((f) => (
              <Chip
                key={f[0]}
                label={f[1]}
                note={String(count(f))}
                left={f[0] === 'late' ? <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: t.c.orangeInk }} /> : null}
                selected={filter === f[0]}
                onPress={() => setFilter(f[0])}
              />
            ))}
          </ScrollView>
          {groups.length === 0 ? (
            <EmptyState art="dome" title="None here" text="Nothing ready matches this filter." />
          ) : (
            <View style={{ gap: 12, marginTop: 2 }}>{groups.map(card)}</View>
          )}
        </>
      )}
    </Screen>
  );
}
