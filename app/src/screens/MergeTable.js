import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useTheme } from '../theme';
import { useAuth, useCan } from '../store/auth';
import { useLive } from '../store/live';
import { send } from '../lib/ws';
import { toast } from '../store/toast';
import { tableAllowed } from '../lib/access';
import { TABLE_STATUS } from '../lib/orders';
import { groupLabel } from '../lib/units';
import { money, plural, tableName } from '../lib/format';
import { Screen } from '../components/Screen';
import { AppHeader } from '../components/AppHeader';
import { Txt, H, Small } from '../components/Txt';
import { Card, Group } from '../components/Card';
import { Head, ListRow, Sec, Tile } from '../components/Rows';
import { Button } from '../components/Button';
import { EmptyState } from '../components/EmptyState';
import { Box } from '../components/Lists';
import { Success, Notice } from '../components/Feedback';
import { Icon } from '../components/Icon';
import { TableArt, TablePieces } from '../components/TableGraphic';
import { usePrices } from '../lib/prices';

const numberOf = (label) => Number(String(label).slice(String(label).lastIndexOf('.') + 1)) || 0;
// 'T1 + T2' -> 'Table 1 + Table 2'
const named = (label) => String(label).split(' + ').map(tableName).join(' + ');

// Merge Table: select the tables, preview what they become, then the success page. It brings tables
// together in the two ways a floor does it:
//   opened on a split table   merge its parts back (T4.1 + T4.2). Free parts simply give their
//                             seats back; parts with bills become one bill.
//   opened on a whole table   join other tables in the same dining area to it for one party
//                             (T3 + T4). The party's order and bill stay on the first table.
// A bill that has been paid is never folded into another.
//   orderPath(id)  where "View Order" leads for this role
export function MergeTable({ tableId, orderPath }) {
  const t = useTheme();
  const router = useRouter();
  const userId = useAuth((s) => s.user?.id);
  const access = useAuth((s) => s.user?.access);
  const manageAll = useCan('orders.manage');
  const tables = useLive((s) => s.tables);
  const orders = useLive((s) => s.orders);
  const asked = tables.find((x) => x.id === tableId);
  const start = asked?.joined_to_id ? tables.find((x) => x.id === asked.joined_to_id) : asked;
  const parentId = start?.status === 'split' ? start.id : start?.parent_table_id;
  const parts = parentId ? tables.filter((x) => x.parent_table_id === parentId).sort((a, b) => numberOf(a.label) - numberOf(b.label)) : [];
  const parent = parentId ? tables.find((x) => x.id === parentId) : null;
  const joining = !parentId;
  const [picked, setPicked] = useState(null); // ids; null until the choices are known
  const [preview, setPreview] = useState(null);
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const [step, setStep] = useState('select'); // select | preview
  const [width, setWidth] = useState(0);

  const orderOf = (table) => orders.find((o) => o.id === table.order_id);
  // Why a table cannot be part of this, or null when it can.
  const block = (table) => {
    if (table.order_status === 'paid') return 'Already paid';
    if (table.order_id) {
      if (!manageAll && table.order_waiter_id !== userId) return `Served by ${table.order_waiter_name ?? 'another waiter'}`;
      const order = orderOf(table);
      if (order?.paid_total > 0) return 'A payment was already taken';
      if (order?.pending_approvals?.length > 0) return 'An approval is pending';
    } else if (table.locked_by && table.locked_by !== userId && !manageAll) return `Taken by ${table.locked_by_name}`;
    return null;
  };

  // Joining: the other whole tables of the same dining area that this person may use.
  const others = joining && start
    ? tables.filter((x) => x.id !== start.id && x.active && x.area_id === start.area_id && !x.parent_table_id && !x.joined_to_id && x.status !== 'split' && (manageAll || tableAllowed(access, x)))
    : [];
  const choices = joining ? others : parts;
  const chosen = picked ?? (joining ? [] : parts.filter((p) => !block(p)).map((p) => p.id));
  const ids = joining && start ? [start.id, ...chosen] : chosen;
  const key = ids.join(',');

  // What will happen comes from the server, so it is exactly what will be saved.
  useEffect(() => {
    setPreview(null);
    if (result || ids.length < 2) return undefined;
    let current = true;
    send('table.merge', { tableIds: ids, preview: true })
      .then((p) => current && setPreview(p))
      .catch((err) => current && setPreview({ error: err.message }));
    return () => {
      current = false;
    };
  }, [key, !!result]); // eslint-disable-line react-hooks/exhaustive-deps

  const prices = usePrices();
  const guestsOf = (table) => table.order_guests ?? orderOf(table)?.guests ?? 0;
  const itemsOf = (table) => table.order_item_count ?? 0;
  const priceOf = (table) => (prices.show && table.order_total > 0 ? money(table.order_total) : null);
  // "4 people · 3 items · ₹680", or "Free · 4 seats".
  const facts = (table) =>
    table.order_id
      ? [guestsOf(table) ? plural(guestsOf(table), 'person', 'people') : null, plural(itemsOf(table), 'item'), priceOf(table)].filter(Boolean).join(' · ')
      : `Free · ${plural(table.seats, 'seat')}`;
  const picks = (joining ? [start, ...others] : parts).filter((x) => x && ids.includes(x.id));
  const people = picks.reduce((n, x) => n + guestsOf(x), 0);
  const items = picks.reduce((n, x) => n + itemsOf(x), 0);
  const seats = picks.reduce((n, x) => n + x.seats, 0);
  const together = picks.map((x) => x.label).join(' + ');

  // ---------- Success ----------
  if (result) {
    const name = groupLabel(result.table);
    const order = result.merged;
    return (
      <Screen
        narrow
        header={<AppHeader crumb="Merge Table" />}
        footer={
          <View style={{ flexDirection: 'row', gap: 10 }}>
            {order && orderPath ? <Button title="View Order" variant="secondary" onPress={() => router.replace(orderPath(order.order_id))} style={{ flex: 1 }} /> : null}
            <Button title="Done" onPress={() => router.back()} style={{ flex: 1 }} />
          </View>
        }
      >
        <Success title="Tables Merged Successfully!" text={`${result.names.join(', ').replace(/, ([^,]*)$/, ' and $1')} have been merged into a single table.`}>
          <Group>
            <ListRow
              title={order?.table_label ?? name}
              sub={[result.people ? plural(result.people, 'person', 'people') : null, plural(result.items, 'item')].filter(Boolean).join(' · ')}
              right={order && prices.show ? <H tabular>{money(order.total)}</H> : null}
              style={{ minHeight: 76 }}
            />
          </Group>
        </Success>
      </Screen>
    );
  }

  if (!start || (!joining && parts.length < 2)) {
    return (
      <Screen header={<AppHeader title="Merge Table" back />}>
        <EmptyState art="table" title="Nothing to merge" text="This table is whole again already. Go back to the tables." />
      </Screen>
    );
  }

  const confirm = async () => {
    setBusy(true);
    try {
      // What was merged is kept with the answer: once joined, the other tables leave the lists above.
      const merged = { names: picks.map((x) => tableName(x.label)), people, items };
      setResult({ ...(await send('table.merge', { tableIds: ids })), ...merged });
    } catch (err) {
      toast(err.message, { icon: 'alert-circle-outline', tone: 'error', duration: 5000 });
    } finally {
      setBusy(false);
    }
  };

  // ---------- Preview ----------
  if (step === 'preview') {
    const lead = picks.find((x) => x.order_id) ?? picks[0];
    return (
      <Screen
        header={<AppHeader title="Merge Tables" subtitle={joining ? start.area_name : undefined} back onBack={() => setStep('select')} />}
        footer={
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Button title="Back" variant="secondary" disabled={busy} onPress={() => setStep('select')} />
            <Button title="Confirm Merge" disabled={!preview || !!preview.error} loading={busy} onPress={confirm} style={{ flex: 1 }} />
          </View>
        }
      >
        <Head title="These tables will be merged" icon="call-merge" />
        <Card style={{ marginTop: 18, paddingVertical: 24, borderRadius: t.radius.big }}>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', gap: 10 }}>
            {picks.map((x, i) => (
              <View key={x.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                {i > 0 ? <Icon name="plus" size={20} color="textSecondary" /> : null}
                <View style={{ alignItems: 'center', maxWidth: 120 }}>
                  <TableArt label={x.label} seats={x.seats} shape={x.parent_table_id ? 'square' : x.shape} status={x.status} guests={guestsOf(x) || undefined} width={100} />
                  <Txt size={13} weight={600} center style={{ paddingTop: 6 }}>
                    {x.order_id ? (guestsOf(x) ? plural(guestsOf(x), 'person', 'people') : (TABLE_STATUS[x.status] ?? TABLE_STATUS.occupied).short) : 'Free'}
                  </Txt>
                  <Small center tabular>
                    {x.order_id ? [plural(itemsOf(x), 'item'), priceOf(x)].filter(Boolean).join(' · ') : plural(x.seats, 'seat')}
                  </Small>
                </View>
              </View>
            ))}
          </View>
          <View style={{ alignItems: 'center', paddingTop: 18, paddingBottom: 14 }}>
            <Icon name="arrow-down" size={24} color="textSecondary" />
          </View>
          <View onLayout={(e) => setWidth(Math.floor(e.nativeEvent.layout.width))} style={{ alignItems: 'center' }}>
            {width ? (
              <TablePieces
                big
                linked
                width={Math.min(width, Math.max(200, picks.length * 120))}
                pieces={picks.map((x) => ({ key: x.id, label: x.label, short: x.label, seats: x.seats, status: lead.status, guests: people || undefined }))}
              />
            ) : null}
            <H center style={{ paddingTop: 12 }}>
              {together}
            </H>
            <Small center tabular>
              {[people ? plural(people, 'person', 'people') : null, plural(items, 'item'), plural(seats, 'seat'), preview?.merged && prices.show ? money(preview.merged.total) : null].filter(Boolean).join(' · ')}
            </Small>
          </View>
        </Card>
        <Txt color="textSecondary" style={{ paddingHorizontal: 8, paddingTop: 16 }}>
          All orders, items and guests will be combined into a single table.
        </Txt>
        {preview?.error ? <Notice tone="error" icon="alert-outline" text={preview.error} style={{ marginTop: 12 }} /> : null}
      </Screen>
    );
  }

  // ---------- Select ----------
  const row = (table, { why, on, fixed }) => (
    <Pressable
      key={table.id}
      onPress={() => setPicked(on ? chosen.filter((id) => id !== table.id) : [...chosen, table.id])}
      disabled={!!why || fixed}
      accessibilityRole="checkbox"
      accessibilityLabel={`${named(groupLabel(table))}. ${why ?? facts(table)}`}
      accessibilityState={{ checked: on, disabled: !!why || !!fixed }}
      aria-checked={on}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 64, paddingVertical: 8, paddingHorizontal: 16, backgroundColor: pressed ? t.c.fill : 'transparent' })}
    >
      <Tile text={groupLabel(table)} tone={why ? 'off' : (TABLE_STATUS[table.status] ?? TABLE_STATUS.free).tile} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <H color={why ? 'hint' : 'text'}>{named(groupLabel(table))}</H>
        <Small tabular>{why ?? facts(table)}</Small>
      </View>
      {why ? <Icon name="lock-outline" size={20} color="textSecondary" /> : <View style={fixed ? { opacity: 0.5 } : null}><Box checked={on} /></View>}
    </Pressable>
  );
  return (
    <Screen
      header={<AppHeader title="Merge Table" subtitle={joining ? start.area_name : undefined} back />}
      footer={choices.length === 0 ? null : <Button title="Next" disabled={ids.length < 2} onPress={() => setStep('preview')} />}
    >
      {choices.length === 0 ? (
        <EmptyState art="table" title="No other table here" text="Only tables in the same dining area can be merged." />
      ) : (
        <>
          <Txt color="textSecondary" style={{ paddingHorizontal: 4, paddingBottom: 14 }}>
            {joining ? `Select the tables to merge with ${named(groupLabel(start))}.` : `Select two or more parts of ${tableName(parent?.label ?? '')}.`}
          </Txt>
          {joining ? (
            <>
              <Group>{row(start, { on: true, fixed: true })}</Group>
              <Sec title="Same dining area" style={{ paddingTop: 20, paddingBottom: 8 }} />
            </>
          ) : null}
          <Group inset={78}>{choices.map((table) => row(table, { why: block(table), on: chosen.includes(table.id) }))}</Group>
        </>
      )}
    </Screen>
  );
}
