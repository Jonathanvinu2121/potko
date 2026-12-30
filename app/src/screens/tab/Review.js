// The order before it is sent, on a tablet (board TabReviewL): its dishes at the left with a counter
// each; at the right who it is for, a note for the kitchen and the tickets it will make. The rules are
// the phone's (see app/(waiter)/new-order/preview.js).
import { useState } from 'react';
import { View } from 'react-native';
import { Redirect, useRouter } from 'expo-router';
import { usePlaceNames } from '../../lib/places';
import { useTheme } from '../../theme';
import { Press } from '../../theme/motion';
import { useMenu } from '../../store/menu';
import { useLive } from '../../store/live';
import { toast } from '../../store/toast';
import { useDraft, lineTotal, takeOff, totals } from '../../store/draft';
import { useSendOrder } from '../../lib/useSendOrder';
import { useHeldTable } from '../../lib/useHeldTable';
import { useTablet } from '../../lib/tablet';
import { usePrices } from '../../lib/prices';
import { money, orderLabel, plural } from '../../lib/format';
import { Screen } from '../../components/Screen';
import { AppHeader } from '../../components/AppHeader';
import { Txt } from '../../components/Txt';
import { FieldScroll } from '../../components/FieldScroll';
import { Glyph } from '../../components/Glyph';
import { VegMark } from '../../components/VegMark';
import { Stepper } from '../../components/Stepper';
import { TextField } from '../../components/TextField';
import { Button } from '../../components/Button';
import { Why } from '../../components/Feedback';
import { EmptyState } from '../../components/EmptyState';
import { ItemSheet } from '../../components/ItemSheet';
import { SidePanel, StatePill, TabHead } from '../../components/Tab';

// Which kitchen gets which dishes, as the server sends them: a dish's own kitchen while that is on,
// else the default one.
function ticketsOf(lines, menuItems, kitchens) {
  const other = kitchens.find((k) => k.is_default) ?? kitchens[0];
  const tickets = new Map();
  for (const line of lines) {
    const own = menuItems.find((m) => m.id === line.itemId)?.terminal_id;
    const kitchen = kitchens.find((k) => k.id === own && k.active) ?? other;
    if (!kitchen) continue;
    const ticket = tickets.get(kitchen.id) ?? { id: kitchen.id, name: kitchen.name, dishes: [], qty: 0 };
    ticket.dishes.push(line.name);
    ticket.qty += line.qty;
    tickets.set(kitchen.id, ticket);
  }
  return [...tickets.values()];
}

export function TabReview() {
  const t = useTheme();
  const prices = usePrices();
  const router = useRouter();
  const wide = useTablet() === 'wide';
  const draft = useDraft();
  const menuItems = useMenu((s) => s.items);
  const kitchens = useLive((s) => s.terminals);
  const table = useHeldTable();
  const place = usePlaceNames()(table?.area_id);
  const { online, sending, sent, locked, sendOrder } = useSendOrder(); // sent: the saved order, once the kitchen has it
  const [editing, setEditing] = useState(null); // the line open in the dish dialog
  if (!draft.type && !sent) return <Redirect href="/new-order" />;

  const { count, subtotal } = totals(draft.lines);
  const adding = !!draft.addTo;
  const dineIn = draft.type === 'dine_in';
  const label = orderLabel(sent ?? draft);
  const crumbs = adding
    ? [{ label: 'Orders', href: '/given-orders' }, { label: draft.table?.label ?? label, href: `/given-orders/${draft.addTo.orderId}` }, { label: 'Review' }]
    : [{ label: 'New order', href: '/new-order' }, { label: draft.table?.label ?? label, href: dineIn ? '/new-order/tables' : '/new-order/details' }, { label: 'Review' }];

  const chip = (text, danger) => (
    <View key={text} style={[{ maxWidth: '100%', minHeight: 26, flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, backgroundColor: danger ? t.c.errorTint : t.c.fill }, t.outline]}>
      {danger ? <Glyph name="alert" size={12} color="errorText" stroke={2.4} /> : null}
      <Txt size={12} weight={600} color={danger ? 'errorText' : 'textSecondary'} style={{ flexShrink: 1 }}>
        {text}
      </Txt>
    </View>
  );

  // One dish: how many (the minus of the last one takes it off), what it is, its price, and the pencil.
  // On an upright tablet the counter and the pencil stand under the words.
  const dish = (line, i) => {
    const name = `${line.name}${line.size ? ` (${line.size})` : ''}`;
    const choices = [...(line.addons || []).map((a) => a.name), ...line.customisations, line.note].filter(Boolean);
    const counter = locked ? (
      <Txt size={16} weight={600} tabular style={{ minWidth: 40 }}>
        {line.qty}×
      </Txt>
    ) : (
      <Stepper apart value={line.qty} name={name} what={name} onChange={(qty) => draft.updateLine(line.key, { qty })} onRemove={() => takeOff(line)} />
    );
    const pencil = locked ? null : (
      <Press onPress={() => setEditing(line)} hitSlop={4} accessibilityRole="button" accessibilityLabel={`Change ${name}`} style={({ pressed }) => [{ width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: pressed ? t.c.fill : t.c.card }, t.edge, t.outline]}>
        <Glyph name="pencil" size={16} color="text" />
      </Press>
    );
    const words = (
      <Press onPress={() => setEditing(line)} disabled={locked} scale={0.99} accessibilityRole={locked ? undefined : 'button'} accessibilityLabel={`${line.qty} ${name}${prices.show ? `, ${money(lineTotal(line))}` : ''}`} accessibilityHint={locked ? undefined : 'Opens the dish to change it'} style={{ flex: 1, minWidth: 0, flexDirection: 'row', gap: 10 }}>
        <VegMark veg={line.veg} style={{ marginTop: 3 }} />
        <View style={{ flex: 1, minWidth: 0, gap: 8 }}>
          <View style={{ flexDirection: 'row', gap: 12 }}>
            <Txt size={16} weight={600} style={{ flex: 1 }}>
              {name}
            </Txt>
            {prices.show ? (
              <Txt size={16} weight={600} tabular>
                {money(lineTotal(line))}
              </Txt>
            ) : null}
          </View>
          {choices.length || line.allergyNote ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              {choices.map((c) => chip(c))}
              {line.allergyNote ? chip(`Allergy: ${line.allergyNote}`, true) : null}
            </View>
          ) : (
            <Txt size={12} weight={500} color="textSecondary">
              No customisation
            </Txt>
          )}
        </View>
      </Press>
    );
    const row = { flexDirection: 'row', alignItems: 'center', gap: 12 };
    return (
      <View key={line.key} style={[{ paddingVertical: 16, borderTopWidth: i ? 1 : 0, borderTopColor: t.c.line }, wide ? row : { gap: 12 }]}>
        {wide ? counter : null}
        {words}
        {wide ? pencil : (
          <View style={[row, { justifyContent: 'space-between' }]}>
            {counter}
            {pencil}
          </View>
        )}
      </View>
    );
  };

  const tile = (glyph, peach) => (
    <View style={{ width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: peach ? t.c.primaryTint : t.c.fill }}>
      <Glyph name={glyph} size={19} color={peach ? 'primary' : 'text'} />
    </View>
  );
  const who = adding ? null : (
    <View style={[{ minHeight: 70, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, paddingHorizontal: 14, borderRadius: 18, borderWidth: 1, borderColor: t.c.insetLine, backgroundColor: t.c.inset }, t.outline]}>
      {tile(dineIn ? 'users' : 'user', true)}
      <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
        <Txt size={14} weight={600} numberOfLines={1}>
          {dineIn ? 'Guests' : draft.customerName || label}
        </Txt>
        {dineIn ? null : (
          <Txt size={12} weight={500} color="textSecondary" numberOfLines={2}>
            {[draft.customerPhone, draft.carNumber, draft.deliveryAddress].filter(Boolean).join(' · ') || 'No phone number'}
          </Txt>
        )}
      </View>
      {locked ? (
        dineIn ? <Txt size={17} weight={600} tabular>{draft.guests ?? 1}</Txt> : null
      ) : dineIn ? (
        <Stepper apart name="guests" value={draft.guests ?? 1} min={1} max={99} onChange={(guests) => useDraft.setState({ guests })} />
      ) : (
        <Button title="Edit" variant="secondary" small label="Edit the customer’s details" onPress={() => router.push('/new-order/details')} />
      )}
    </View>
  );
  const tickets = ticketsOf(draft.lines, menuItems, kitchens ?? []);

  return (
    <Screen fixed header={<AppHeader crumbs={crumbs} still={!!sent} />}>
      <TabHead
        title={adding ? 'Review added items' : 'Review order'}
        sub={[label, dineIn ? place : null].filter(Boolean).join(' · ')}
        right={<StatePill big label={sent ? 'Sent to kitchen' : 'Not sent yet'} tone={sent ? 'success' : 'warning'} />}
      />
      <View style={{ flex: 1, minHeight: 0, flexDirection: 'row', gap: wide ? 20 : 16, marginTop: 16 }}>
        <FieldScroll showsVerticalScrollIndicator={false} style={{ flex: 1, minWidth: 0 }} contentContainerStyle={{ gap: 12, paddingBottom: 4 }}>
          {draft.lines.length ? (
            <View style={[{ paddingTop: 16, paddingHorizontal: 20, paddingBottom: 4, borderRadius: 20, backgroundColor: t.c.card }, t.edge, t.outline]}>
              <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 12 }}>
                <Txt size={17} weight={600} accessibilityRole="header">
                  Items
                </Txt>
                <Txt size={13} weight={500} color="textSecondary" tabular accessibilityLiveRegion="polite">
                  {plural(draft.lines.length, 'item')} · {count} qty
                </Txt>
              </View>
              {draft.lines.map(dish)}
            </View>
          ) : (
            <EmptyState compact art="plate" title="Nothing in this order yet" text="Add items to send it to the kitchen." />
          )}
          {locked ? null : (
            <Press onPress={() => router.back()} accessibilityRole="button" accessibilityLabel="Add more items" style={({ pressed }) => [{ minHeight: 54, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderRadius: 16, borderWidth: 1, borderStyle: 'dashed', borderColor: t.c.dashed, backgroundColor: pressed ? t.c.fill : 'transparent' }, t.outline]}>
              <Glyph name="plus" size={16} color="link" stroke={2.4} />
              <Txt size={15} weight={600} color="link">
                Add more items
              </Txt>
            </Press>
          )}
        </FieldScroll>

        <SidePanel
          title="Order summary"
          width={wide ? 380 : 342}
          foot={
            <View style={{ gap: 14 }}>
              {prices.show ? (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Txt size={15} weight={600}>
                      Items total
                    </Txt>
                    <Txt size={12} weight={500} color="textSecondary">
                      Taxes and discounts are added on the bill
                    </Txt>
                  </View>
                  <Txt size={26} weight={600} tabular style={{ letterSpacing: -0.5 }}>
                    {money(subtotal)}
                  </Txt>
                </View>
              ) : null}
              {!online && !sent ? <Why>Not connected. You can send as soon as the connection is back.</Why> : null}
              {sent ? (
                <View accessibilityRole="alert" style={{ minHeight: 56, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, borderRadius: 18, backgroundColor: t.c.success }}>
                  <Glyph name="check" size={20} color="onSolid" stroke={2.6} />
                  <Txt size={16} weight={600} color="onSolid" tabular>
                    Sent · Order #{sent.number}
                  </Txt>
                </View>
              ) : (
                <Button title="Send to Kitchen" amount={prices.show && count > 0 ? money(subtotal) : undefined} icon="send" loading={sending} disabled={!online || !count} onPress={sendOrder} style={{ borderRadius: 18 }} />
              )}
            </View>
          }
        >
          <View style={{ gap: 18 }}>
            {who}
            <TextField label="Note for the kitchen" placeholder="For the whole order, not one dish" value={draft.kitchenNote} editable={!locked} maxLength={200} onChangeText={(kitchenNote) => useDraft.setState({ kitchenNote })} />
            {tickets.length ? (
              <View style={{ gap: 12 }}>
                <Txt size={13} weight={600} accessibilityRole="header" style={{ paddingHorizontal: 4 }}>
                  Kitchen tickets
                </Txt>
                {tickets.map((k) => (
                  <View key={k.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                    {tile('receipt')}
                    <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
                      <Txt size={14} weight={600} numberOfLines={1}>
                        {k.name}
                      </Txt>
                      <Txt size={12} weight={500} color="textSecondary" numberOfLines={1}>
                        {k.dishes.join(', ')}
                      </Txt>
                    </View>
                    <View style={[{ minHeight: 26, justifyContent: 'center', paddingHorizontal: 10, borderRadius: 999, backgroundColor: t.c.fill }, t.outline]}>
                      <Txt size={12} weight={600} color="textSecondary" tabular>
                        {k.qty} qty
                      </Txt>
                    </View>
                  </View>
                ))}
              </View>
            ) : null}
          </View>
        </SidePanel>
      </View>

      <ItemSheet item={editing ? menuItems.find((m) => m.id === editing.itemId) ?? null : null} line={editing} onClose={() => setEditing(null)} onDone={(message) => toast(message, { icon: 'check' })} />
    </Screen>
  );
}
