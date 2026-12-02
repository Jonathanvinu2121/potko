import { useState } from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { useTheme } from '../theme';
import { useAuth, useCan } from '../store/auth';
import { useLive } from '../store/live';
import { send } from '../lib/ws';
import { toast } from '../store/toast';
import { tableAllowed } from '../lib/access';
import { groupLabel } from '../lib/units';
import { usePrices } from '../lib/prices';
import { money, plural, tableName } from '../lib/format';
import { itemCount } from '../lib/orders';
import { Screen } from '../components/Screen';
import { AppHeader } from '../components/AppHeader';
import { Txt, H, Small } from '../components/Txt';
import { Icon } from '../components/Icon';
import { Card, Group } from '../components/Card';
import { Head, ListRow, Sec } from '../components/Rows';
import { Button } from '../components/Button';
import { EmptyState } from '../components/EmptyState';
import { Success } from '../components/Feedback';
import { TableCard } from '../components/TableCard';
import { TableArt } from '../components/TableGraphic';
import { useManyFloors } from '../components/AreaPicker';

// 'T1 + T2' -> 'Table 1 + Table 2': the words a guest would use, never 'Table T1'.
const names = (label) => String(label).split(' + ').map(tableName).join(' + ');

// Transfer Table, in three steps:
//   Select   the free table to move to, drawn as on the floor
//   Preview  From T3 (4 people · 6 items · ₹1,300) -> To T5 (empty table · 4 seats)
//   Success  "Table Transferred Successfully!", with View Order and Done
// A party can move at any point: while ordering, while the kitchen is cooking, while eating, or
// after paying. The order, its dishes and its kitchen tickets go with them, and the kitchen sees the
// new table at once. The old table is free again.
//   orderPath(id)  where "View Order" leads for this role (left out: no View Order button)
export function TransferTable({ orderId, orderPath }) {
  const t = useTheme();
  const router = useRouter();
  const access = useAuth((s) => s.user?.access);
  const manageAll = useCan('orders.manage');
  const prices = usePrices();
  const order = useLive((s) => s.orders.find((o) => o.id === orderId));
  const tables = useLive((s) => s.tables);
  const areas = useLive((s) => s.areas);
  const manyFloors = useManyFloors();
  const [to, setTo] = useState(null);
  const [step, setStep] = useState('select'); // select | preview
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const [width, setWidth] = useState(0);

  const facts = (o) => [o.guests ? plural(o.guests, 'person', 'people') : null, plural(itemCount(o), 'item')].filter(Boolean).join(' · ');

  // ---------- Success ----------
  if (result) {
    return (
      <Screen
        narrow
        header={<AppHeader crumb="Transfer Table" />}
        footer={
          <View style={{ flexDirection: 'row', gap: 10 }}>
            {orderPath ? <Button title="View Order" variant="secondary" onPress={() => router.replace(orderPath(result.order.id))} style={{ flex: 1 }} /> : null}
            <Button title="Done" onPress={() => router.back()} style={{ flex: 1 }} />
          </View>
        }
      >
        <Success title="Table Transferred Successfully!" text={`${names(result.from)} has been moved to ${names(result.to)}.`}>
          <Group>
            <ListRow title={result.to} sub={facts(result.order)} right={prices.show ? <H tabular>{money(result.order.total)}</H> : null} style={{ minHeight: 76 }} />
          </Group>
        </Success>
      </Screen>
    );
  }

  if (!order || !order.table_id || ['closed', 'cancelled', 'merged'].includes(order.status)) {
    return (
      <Screen header={<AppHeader title="Transfer Table" back />}>
        <EmptyState art="table" title="Nothing to transfer" text="This table has no order any more." />
      </Screen>
    );
  }

  // Free tables this person may use: whole tables, the free parts of a split table, and tables
  // joined ahead of time (shown as one).
  const free = tables.filter((x) => x.active && x.status === 'free' && !x.locked_by && !x.joined_to_id && (manageAll || tableAllowed(access, x)));
  const chosen = free.find((x) => x.id === to);
  const seatsOf = (x) => x.seats + (x.joined || []).reduce((n, j) => n + j.seats, 0);
  const subtitle = `Order #${order.number} · ${names(order.table_label)}`;

  const confirm = async () => {
    setBusy(true);
    try {
      setResult(await send('table.transfer', { orderId: order.id, toTableId: to }));
    } catch (err) {
      toast(err.message, { icon: 'alert-circle-outline', tone: 'error', duration: 5000 });
    } finally {
      setBusy(false);
    }
  };

  // ---------- Preview ----------
  if (step === 'preview' && chosen) {
    const from = tables.find((x) => x.id === order.table_id);
    const side = (title, art, lines) => (
      <View style={{ flex: 1, alignItems: 'center' }}>
        {art}
        <Txt size={13} weight={600} style={{ paddingTop: 6 }}>
          {title}
        </Txt>
        {lines.filter(Boolean).map((words) => (
          <Small key={words} center tabular>
            {words}
          </Small>
        ))}
      </View>
    );
    return (
      <Screen
        header={<AppHeader title="Transfer Table" subtitle={subtitle} back onBack={() => setStep('select')} />}
        footer={
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Button title="Back" variant="secondary" disabled={busy} onPress={() => setStep('select')} />
            <Button title="Transfer Table" loading={busy} onPress={confirm} style={{ flex: 1 }} />
          </View>
        }
      >
        <Head title="Move this table to" icon="swap-horizontal" />
        <Card style={{ marginTop: 18, paddingVertical: 30, borderRadius: t.radius.big, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          {side('From', <TableArt label={order.table_label} seats={from?.seats ?? 4} shape={from?.parent_table_id ? 'square' : from?.shape} status={from?.status ?? 'occupied'} guests={order.guests || undefined} width={104} />, [
            facts(order),
            prices.show ? money(order.total) : null,
          ])}
          <Icon name="arrow-right" size={24} color="textSecondary" />
          {side('To', <TableArt label={groupLabel(chosen)} seats={seatsOf(chosen)} shape={chosen.shape} status="chosen" width={104} />, ['Empty table', plural(seatsOf(chosen), 'seat')])}
        </Card>
        <Txt color="textSecondary" style={{ paddingHorizontal: 8, paddingTop: 16 }}>
          All order history, items and payment details will be moved to {names(groupLabel(chosen))}. The kitchen is told at once.
        </Txt>
      </Screen>
    );
  }

  // ---------- Select ----------
  const gapX = 8;
  const columns = width >= 560 ? Math.max(t.d.columns, Math.floor(width / 150)) : t.d.columns;
  const cell = width ? Math.floor((width - gapX * (columns - 1)) / columns) : 0;
  return (
    <Screen header={<AppHeader title="Transfer Table" subtitle={subtitle} back />} footer={free.length === 0 ? null : <Button title="Next" disabled={!chosen} onPress={() => setStep('preview')} />}>
      {free.length === 0 ? (
        <EmptyState art="table" title="No free table" text="Every table is in use right now." />
      ) : (
        <View onLayout={(e) => setWidth(Math.floor(e.nativeEvent.layout.width))}>
          <Head title="Select destination table" icon="swap-horizontal" />
          {areas.map((area) => {
            const here = free.filter((x) => x.area_id === area.id);
            if (here.length === 0) return null;
            return (
              <View key={area.id}>
                <Sec title={`${manyFloors && area.floor_name ? `${area.floor_name} · ` : ''}${area.name}`} style={{ paddingTop: 18, paddingBottom: 8 }} />
                <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: gapX, rowGap: 6 }}>
                  {cell
                    ? here.map((x) => (
                        <View key={x.id} style={{ width: cell }}>
                          <TableCard table={{ ...x, label: groupLabel(x), seats: seatsOf(x) }} width={cell} selected={to === x.id} onPress={() => setTo(x.id)} />
                        </View>
                      ))
                    : null}
                </View>
              </View>
            );
          })}
        </View>
      )}
    </Screen>
  );
}
