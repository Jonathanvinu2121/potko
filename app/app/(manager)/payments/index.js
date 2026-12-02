import { useCallback, useState } from 'react';
import { Pressable, View } from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useTheme, Surface } from '../../../src/theme';
import { useCan } from '../../../src/store/auth';
import { useLive } from '../../../src/store/live';
import { api } from '../../../src/lib/api';
import { useNow, minutesSince } from '../../../src/lib/useNow';
import { money, orderLabel, plural, ago, tableName, duration } from '../../../src/lib/format';
import { isOpen, itemCount, amountDue, allSettled, handedOver, APPROVAL_TYPES, TYPE_ICON } from '../../../src/lib/orders';
import { personLine } from '../../../src/lib/roles';
import { approvalText } from '../../../src/lib/approvals';
import { Screen } from '../../../src/components/Screen';
import { AppHeader } from '../../../src/components/AppHeader';
import { Txt, H, Small, Title } from '../../../src/components/Txt';
import { Icon } from '../../../src/components/Icon';
import { Group } from '../../../src/components/Card';
import { Chip } from '../../../src/components/Chip';
import { ListRow, Sec, Tile } from '../../../src/components/Rows';
import { ChipRow, Tabs, WordTabs } from '../../../src/components/Lists';
import { ListState, Notice } from '../../../src/components/Feedback';
import { IconTile, Avatar } from '../../../src/components/Picture';

const TYPES = [
  { key: 'dine_in', label: 'Dine-in' },
  { key: 'takeaway', label: 'Takeaway' },
  { key: 'delivery', label: 'Delivery' },
];
const KINDS = ['discount', 'cancel', 'void', 'refund'];

// Payments & Approvals.
//   Payments   every bill waiting to be settled. Choose one, then review it.
//   Approvals  requests that need a manager: discount, cancellation, void, refund.
export default function Payments() {
  const t = useTheme();
  const router = useRouter();
  const params = useLocalSearchParams();
  const collects = useCan('payments.collect');
  const decides = useCan('approvals.decide');
  const orders = useLive((s) => s.orders);
  const areas = useLive((s) => s.areas);
  const pending = useLive((s) => s.approvals);
  const synced = useLive((s) => s.synced);
  const now = useNow();
  const [tab, setTab] = useState(params.tab === 'approvals' || !collects ? 'approvals' : 'payments');
  const [type, setType] = useState('all');
  const [areaId, setAreaId] = useState(null);
  const [kind, setKind] = useState('all');
  const [decided, setDecided] = useState([]);

  // Requests decided in the last day are listed under the waiting ones.
  useFocusEffect(
    useCallback(() => {
      if (!decides) return;
      api('/approvals')
        .then((r) => setDecided(r.approvals))
        .catch(() => {});
    }, [decides, pending.length])
  );

  // The queue: bills that were asked for, and bills where part of the money is already in.
  const queue = orders
    .filter((o) => isOpen(o) && (o.bill_requested_at || o.paid_total > 0))
    .sort((a, b) => new Date(a.bill_requested_at ?? a.created_at) - new Date(b.bill_requested_at ?? b.created_at));
  const served = orders.filter((o) => isOpen(o) && allSettled(o) && !o.bill_requested_at && !(o.paid_total > 0)).length;
  const shown = queue.filter((o) => (type === 'all' || o.type === type) && (!areaId || o.area_id === areaId));

  const isKind = (a) => kind === 'all' || a.type === kind;
  const waiting = pending.filter(isKind);
  const done = decided.filter((d) => isKind(d) && !pending.some((p) => p.id === d.id));
  const tabs = [
    ...(collects ? [{ value: 'payments', label: 'Payments', badge: queue.length || undefined }] : []),
    ...(decides ? [{ value: 'approvals', label: 'Approvals', badge: pending.length || undefined }] : []),
  ];

  // One bill of the queue. Its square says what state it is in: black asked for, amber partly paid.
  const bill = (order) => {
    const due = amountDue(order);
    const closed = handedOver(order);
    const tone = order.paid_total > 0 ? 'warning' : closed || !order.bill_requested_at ? 'plain' : 'ink';
    return (
      <ListRow
        key={order.id}
        top
        left={order.type === 'dine_in' ? <Tile text={order.table_label} tone={tone} /> : <Tile icon={TYPE_ICON[order.type]} tone={tone} />}
        title={
          <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 12 }}>
            <H style={{ flex: 1 }}>{orderLabel(order)}</H>
            <H tabular>{money(due)}</H>
          </View>
        }
        sub={[order.guests ? plural(order.guests, 'guest') : null, order.area_name, order.waiter_name, closed ? (order.type === 'dine_in' ? 'Table closed' : 'Closed') : null].filter(Boolean).join(' · ')}
        label={`${orderLabel(order)}, ${money(due)}, proceed to bill`}
        onPress={() => router.push(`/payments/bill/${order.id}`)}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Small tabular style={{ flex: 1 }}>
            #{order.number} · {plural(itemCount(order), 'item')} · waiting {duration(minutesSince(order.bill_requested_at ?? order.created_at, now))}
            {order.paid_total > 0 ? (
              <Txt size={13} weight={600} color="warning" tabular>
                {' '}
                · {money(order.paid_total)} paid
              </Txt>
            ) : null}
          </Small>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}>
            <Txt size={15} weight={600} color="orangeInk">
              Proceed
            </Txt>
            <Icon name="chevron-right" size={18} color="accent" />
          </View>
        </View>
      </ListRow>
    );
  };

  // One request: what it is about, what it does to the bill, who asked and why.
  const request = (a) => {
    const meta = APPROVAL_TYPES[a.type] ?? APPROVAL_TYPES.discount;
    const text = approvalText(a);
    const open = a.status === 'pending';
    const place = a.table_label ? tableName(a.table_label) : orderLabel({ type: a.order_type, customer_name: a.customer_name, car_number: a.car_number });
    return (
      <Surface.Provider key={a.id} value="card">
        <Pressable
          onPress={() => router.push(`/payments/approval/${a.id}`)}
          accessibilityRole="button"
          accessibilityLabel={`${meta.title}, ${a.table_label ? tableName(a.table_label) : `order ${a.order_number}`}, ${a.status}`}
          style={({ pressed }) => [{ padding: 16, borderRadius: t.radius.card, backgroundColor: pressed ? t.c.fill : t.c.card }, t.lift, t.outline]}
        >
          <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 14 }}>
            <IconTile icon={meta.icon} tone={meta.tone} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <H>{meta.title}</H>
              <Small tabular>
                {place} · Order #{a.order_number}
              </Small>
            </View>
            <Small tabular>{ago(a.created_at, now)}</Small>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 12, paddingTop: 14, paddingBottom: 10 }}>
            <Txt style={{ flex: 1 }}>{text.line}</Txt>
            {text.amount ? (
              <Title color="error" tabular>
                − {money(text.amount)}
              </Title>
            ) : null}
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Avatar name={a.requested_by_name} role={a.requested_by_role} size={32} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Small>
                {personLine(a.requested_by_name, a.requested_by_role)}
                {a.decided_by_name ? ` · ${a.status} by ${a.decided_by_name}` : ''}
              </Small>
              {a.payload?.reason ? <Small>“{a.payload.reason}”</Small> : null}
            </View>
            {open ? <Icon name="chevron-right" size={20} color="textSecondary" /> : <Chip label={a.status === 'approved' ? 'Approved' : 'Rejected'} tone={a.status === 'approved' ? 'success' : 'neutral'} tall />}
          </View>
        </Pressable>
      </Surface.Provider>
    );
  };

  return (
    <Screen narrow header={<AppHeader title="Payments" />}>
      {tabs.length > 1 ? <Tabs options={tabs} value={tab} onChange={setTab} /> : null}

      {tab === 'payments' ? (
        <>
          <WordTabs
            options={[{ value: 'all', label: `All ${queue.length}` }, ...TYPES.map((x) => ({ value: x.key, label: `${x.label} ${queue.filter((o) => o.type === x.key).length}` }))]}
            value={type}
            onChange={setType}
            style={{ marginTop: 8 }}
          />
          {areas.length > 1 && queue.length > 0 ? (
            <ChipRow style={{ marginTop: 4 }}>
              {areas.map((a) => (
                <Chip key={a.id} label={a.name} note={String(queue.filter((o) => o.area_id === a.id).length)} selected={areaId === a.id} onPress={() => setAreaId(areaId === a.id ? null : a.id)} />
              ))}
            </ChipRow>
          ) : null}

          <View style={{ gap: 12, paddingTop: 12 }}>
            {!synced ? (
              <ListState loading rowHeight={92} />
            ) : shown.length === 0 ? (
              <ListState empty art="slip" title={queue.length ? 'No bills match' : 'No bills waiting'} text={queue.length ? 'Clear the filters to see every bill in the queue.' : 'A bill joins this queue when a waiter asks for it.'} />
            ) : (
              <Group inset={78}>{shown.map(bill)}</Group>
            )}
            {served > 0 ? <Notice text={`${plural(served, 'order')} fully served and not yet asked for the bill. Open ${served === 1 ? 'it' : 'one'} from Tables to bill it now.`} /> : null}
          </View>
        </>
      ) : (
        <>
          <WordTabs
            options={[{ value: 'all', label: `All ${pending.length}` }, ...KINDS.map((k) => ({ value: k, label: `${APPROVAL_TYPES[k].label} ${pending.filter((a) => a.type === k).length}` }))]}
            value={kind}
            onChange={setKind}
            style={{ marginTop: 8 }}
          />
          <View style={{ gap: 12, paddingTop: 10 }}>
            {!synced ? (
              <ListState loading rowHeight={140} />
            ) : waiting.length + done.length === 0 ? (
              <View style={{ alignItems: 'center', paddingTop: 72, paddingHorizontal: 32 }}>
                <IconTile icon="check-all" tone="success" size={64} />
                <Title center style={{ paddingTop: 18 }}>
                  Nothing waiting
                </Title>
                <Txt center color="textSecondary" style={{ paddingTop: 6 }}>
                  Discount, cancellation, void and refund requests appear here the moment they are made.
                </Txt>
              </View>
            ) : (
              <>
                {waiting.map(request)}
                {done.length > 0 ? <Sec title="Decided in the last day" style={{ paddingTop: waiting.length ? 8 : 0 }} /> : null}
                {done.map(request)}
              </>
            )}
          </View>
        </>
      )}
    </Screen>
  );
}
