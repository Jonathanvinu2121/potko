// Approvals on a desktop (board A4): the requests in a column, the chosen one in full beside it, and
// Reject and Approve at the foot. Approving asks for the manager's PIN; a discount can be changed first.
import { memo, useCallback, useEffect, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { useTheme } from '../../theme';
import { Press, Enter } from '../../theme/motion';
import { useAuth, useCan } from '../../store/auth';
import { useLive } from '../../store/live';
import { api } from '../../lib/api';
import { approvalPlace, useApprovals } from '../../lib/useApprovals';
import { ago, clock, dayTime, money, money2, plural } from '../../lib/format';
import { ITEM_STATUS, liveItems, methodLabel, TYPE_LABEL } from '../../lib/orders';
import { minutesSince, useNow } from '../../lib/useNow';
import { ROLE_LABEL } from '../../lib/roles';
import { Screen } from '../../components/Screen';
import { AppHeader } from '../../components/AppHeader';
import { Txt } from '../../components/Txt';
import { FieldScroll } from '../../components/FieldScroll';
import { Glyph } from '../../components/Glyph';
import { VegMark } from '../../components/VegMark';
import { SearchField } from '../../components/Lists';
import { ListState, Notice } from '../../components/Feedback';
import { TextField } from '../../components/TextField';
import { TableFilterSheet, NO_FILTER, filterCount } from '../../components/TableFilters';
import { DeskButton, DeskLink, FoldHandle, Groove, NoMatch, PeachTile, Pill, TextToggle } from '../../components/Desk';

const KINDS = {
  discount: { one: 'Discount', title: 'Discount approval', many: 'Discounts', glyph: 'tag', tone: 'primaryTint', color: 'primary', word: 'Discount' },
  cancel: { one: 'Cancel item', title: 'Cancel approval', many: 'Cancels', glyph: 'cancel-circle', tone: 'cancelTint', color: 'cancelInk', word: 'Taken off' },
  void: { one: 'Void item', title: 'Void approval', many: 'Voids', glyph: 'receipt-x', tone: 'voidTint', color: 'voidInk', word: 'Taken off' },
  refund: { one: 'Refund', title: 'Refund approval', many: 'Refunds', glyph: 'cash', tone: 'errorTint', color: 'errorText', word: 'Given back' },
};
const round2 = (n) => Math.round(n * 100) / 100;
const asks = (a) => {
  const p = a.payload ?? {};
  if (a.type === 'discount') return p.type === 'amount' ? money(p.value) : `${p.value ?? p.pct}%`;
  if (a.type === 'refund') return money(p.amount);
  return plural(p.qty ?? a.item_qty ?? 1, 'item');
};
const refOf = (a) => (a.type === 'discount' || a.type === 'refund' ? `Bill #${a.order_number}${a.payload?.item ? ` · ${a.payload.item}` : ''}` : `Order #${a.order_number}`);
const stateOf = (a) => (a.status === 'pending' ? ['Pending', 'primary'] : a.status === 'approved' ? ['Approved', 'success'] : ['Declined', 'neutral']);

// A few facts in a row with a small dot between them.
function Dots({ facts, size = 13, color = 'textSecondary' }) {
  const t = useTheme();
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
      {facts.filter(Boolean).map((f, i) => (
        <View key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          {i ? <View style={{ width: 4, height: 4, borderRadius: 2, backgroundColor: t.c.floorDot }} /> : null}
          {typeof f === 'string' ? (
            <Txt size={size} weight={500} color={color} tabular numberOfLines={1}>
              {f}
            </Txt>
          ) : (
            f
          )}
        </View>
      ))}
    </View>
  );
}

// Drawn again only when something about this request changed: a day's list can be long.
//   onPick(id)  always the same function
const RequestCard = memo(function RequestCard({ a, order, on, now, onPick }) {
  const t = useTheme();
  const k = KINDS[a.type] ?? KINDS.discount;
  const [label, tone] = stateOf(a);
  const mins = minutesSince(a.created_at, now);
  const slow = a.status === 'pending' && mins >= 10;
  const items = order ? liveItems(order).length : null;
  return (
    <Press
      scale={0.99}
      onPress={() => onPick(a.id)}
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      aria-current={on ? 'true' : undefined}
      accessibilityLabel={`${k.one}, ${asks(a)}, ${approvalPlace(a)}, ${refOf(a)}, asked by ${a.requested_by_name}, ${label}`}
      style={({ hovered }) => [
        { gap: 7, paddingVertical: 9, paddingHorizontal: 12, borderRadius: 15, borderWidth: on ? 2 : 1, margin: on ? 0 : 1, borderColor: on ? t.c.primary : hovered ? t.c.chair : t.c.cardLine, backgroundColor: on ? t.c.primaryWash : t.c.card },
        on ? null : t.lift,
      ]}
    >
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10 }}>
        <PeachTile glyph={k.glyph} size={32} radius={9} tone={k.tone} color={k.color} mark={16} />
        <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
          <Txt size={14} weight={600} numberOfLines={1}>
            {k.one}
          </Txt>
          <Txt size={12} weight={500} color="textSecondary" numberOfLines={1} tabular>
            {refOf(a)} · {approvalPlace(a)}
          </Txt>
        </View>
        <Txt size={15} weight={600} tabular>
          {asks(a)}
        </Txt>
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <Dots size={12} facts={[order?.guests ? plural(order.guests, 'guest') : null, TYPE_LABEL[a.order_type ?? order?.type]]} />
        <Pill label={label} tone={tone} />
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, paddingTop: 7, borderTopWidth: 1, borderTopColor: on ? t.c.primaryLine : t.c.line }}>
        <Dots
          size={12}
          facts={[
            a.requested_by_name?.split(' ')[0],
            items ? plural(items, 'item') : null,
            <Txt key="t" size={12} weight={slow ? 600 : 500} color={slow ? 'warningText' : 'textSecondary'} tabular>
              {ago(a.status === 'pending' ? a.created_at : a.decided_at, now).replace(/^Just/, 'just')}
            </Txt>,
          ]}
        />
        <View style={{ width: 26, height: 26, borderRadius: 8, alignItems: 'center', justifyContent: 'center', borderWidth: on ? 0 : 1, borderColor: t.c.cardLine, backgroundColor: on ? t.c.primary : t.c.card }}>
          <Glyph name="arrow-right" size={14} color={on ? 'onPrimary' : 'text'} />
        </View>
      </View>
    </Press>
  );
});

function Fact({ glyph, title, sub }) {
  const t = useTheme();
  return (
    <View style={[{ flexGrow: 1, flexBasis: 150, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 7, paddingHorizontal: 10, borderRadius: 13 }, t.edge]}>
      <PeachTile glyph={glyph} size={30} radius={9} mark={15} />
      <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
        <Txt size={13} weight={600} numberOfLines={1}>
          {title}
        </Txt>
        <Txt size={12} weight={500} color="textSecondary" numberOfLines={1} tabular>
          {sub}
        </Txt>
      </View>
    </View>
  );
}

// One request in full, read from the server: the bill's dishes, the money before and after, and the
// two answers. Key it by the request, so it starts clean for each.
function Request({ id, row, deciding, now }) {
  const t = useTheme();
  const router = useRouter();
  const decides = useCan('approvals.decide');
  const live = useLive((s) => s.approvals.some((a) => a.id === id));
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [folded, setFolded] = useState(false);
  const [change, setChange] = useState(null); // { type, value, note } while a different discount is being given
  const load = useCallback(() => {
    setError(null);
    api(`/approvals/${id}`)
      .then(setData)
      .catch((err) => setError(err.message));
  }, [id]);
  useEffect(load, [load, live]);

  if (!data) return <View style={{ flex: 1, padding: 22 }}><ListState loading={!error} error={error} onRetry={load} rows={4} rowHeight={84} /></View>;

  const { approval: a, order, discounts_today: given } = data;
  const k = KINDS[a.type] ?? KINDS.discount;
  const p = a.payload || {};
  const waiting = a.status === 'pending';
  const [label, tone] = stateOf(a);
  const lines = liveItems(order);
  const isDiscount = a.type === 'discount';
  const pct = p.value ?? p.pct;
  // A different discount, checked before the PIN is asked.
  const chosen = change ? { type: change.type, value: Number(change.value) || 0 } : null;
  const tooMuch = chosen && (chosen.type === 'amount' ? chosen.value > order.subtotal : chosen.value > 100);
  const differs = chosen && (chosen.type !== (p.type || 'pct') || chosen.value !== Number(pct));
  const paid = p.paid ?? order.paid_total ?? 0;
  const from = a.type === 'refund' ? paid : (p.total_before ?? order.total);
  const to = a.type === 'refund' ? round2(paid - (p.amount ?? 0)) : (p.total_after ?? order.total);
  const off = round2(from - to);
  const keep = from > 0 ? Math.max(0, Math.min(100, (to / from) * 100)) : 100;
  const reason = p.reason || (isDiscount ? 'No reason given' : a.type === 'refund' ? `Give back by ${methodLabel(p.method)}` : 'No reason given');
  const kitchen = ITEM_STATUS[p.item_status ?? a.item_status];
  const first = a.requested_by_name?.split(' ')[0];

  return (
    <>
      <FieldScroll style={{ flex: 1 }} contentContainerStyle={{ paddingVertical: 12, paddingHorizontal: 16, gap: 9 }}>
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12 }}>
          <View style={{ width: 36, height: 36, borderRadius: 11, borderWidth: 1, borderColor: t.c.primaryLine, alignItems: 'center', justifyContent: 'center', backgroundColor: t.c[k.tone] }}>
            <Glyph name={k.glyph} size={18} color={k.color} />
          </View>
          <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
            <Txt size={17} weight={600} accessibilityRole="header">
              {k.title}
            </Txt>
            <Dots size={12} facts={[`Request #${a.id}`, a.requested_by_name, ago(a.created_at, now).replace(/^Just/, 'just')]} />
          </View>
          <Pill dot label={label} tone={tone} />
        </View>

        {!waiting ? (
          <Notice tone={a.status === 'approved' ? 'success' : 'neutral'} icon={a.status === 'approved' ? 'check' : 'close'} title={`${label} by ${a.decided_by_name ?? 'a manager'} · ${dayTime(a.decided_at)}`} text={p.decision_reason || undefined} />
        ) : null}
        {a.type === 'cancel' && waiting && kitchen ? <Notice tone="warning" icon="alert-outline" text={`The kitchen has already started this dish (${kitchen.label.toLowerCase()}), so the food is lost if it is cancelled.`} /> : null}

        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          <Fact glyph="tables" title={approvalPlace(a)} sub={a.area_name ?? row?.area_name ?? TYPE_LABEL[order.type]} />
          <Fact glyph="receipt" title={refOf(a)} sub={`${clock(order.created_at)} · ${TYPE_LABEL[order.type]}`} />
          <Fact glyph="users" title={a.requested_by_name} sub={ROLE_LABEL[a.requested_by_role] ?? 'Requested by'} />
        </View>

        <View>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingBottom: 2 }}>
            <Txt size={13} weight={600} accessibilityRole="header">
              Bill details <Txt size={13} weight={500} color="textSecondary">· {plural(lines.length, 'item')}</Txt>
            </Txt>
            <TextToggle title={folded ? 'Expand' : 'Collapse'} label={folded ? 'Show the bill' : 'Hide the bill'} up={!folded} expanded={!folded} onPress={() => setFolded((v) => !v)} />
          </View>
          {folded ? null : (
            <>
              {lines.map((i) => {
                const asked = i.id === a.order_item_id;
                return (
                  <View key={i.id} style={[{ minHeight: 26, flexDirection: 'row', alignItems: 'center', gap: 10 }, asked ? { marginHorizontal: -10, paddingHorizontal: 10, borderRadius: 10, backgroundColor: t.c[k.tone] } : null]}>
                    <VegMark veg={i.veg} size={12} />
                    <Txt size={13} weight={600} color={asked ? k.color : 'text'} style={{ flex: 1, minWidth: 0 }}>
                      {i.name_snapshot} {i.size ? <Txt size={13} weight={500} color="textSecondary">{i.size}</Txt> : null}
                    </Txt>
                    <Txt size={13} weight={500} color="textSecondary" tabular style={{ width: 60 }}>
                      ×{i.qty}
                    </Txt>
                    <Txt size={13} weight={500} color="textSecondary" tabular style={{ width: 80, textAlign: 'right' }}>
                      {money(i.unit_price)}
                    </Txt>
                    <Txt size={13} weight={600} tabular style={{ width: 90, textAlign: 'right' }}>
                      {money(round2(i.qty * i.unit_price))}
                    </Txt>
                  </View>
                );
              })}
              <View style={{ marginTop: 3, paddingTop: 2, borderTopWidth: 1, borderTopColor: t.c.line }}>
                {[['Tax', order.tax_total ?? order.tax]].filter(([, v]) => Number(v) > 0).map(([name, v]) => (
                  <View key={name} style={{ height: 24, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                    <Txt size={13} weight={500} color="textSecondary">{name}</Txt>
                    <Txt size={13} weight={600} tabular>{money2(v)}</Txt>
                  </View>
                ))}
              </View>
            </>
          )}
        </View>

        <View style={{ gap: 7, paddingVertical: 10, paddingHorizontal: 14, borderRadius: 15, borderWidth: 1, borderColor: t.c.primaryLine, backgroundColor: t.c.primaryWash }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
            <Txt size={12} weight={600} color="orangeInk" style={{ flex: 1 }}>
              Reason · {reason}
            </Txt>
            <View style={{ minHeight: 22, justifyContent: 'center', paddingHorizontal: 10, borderRadius: 999, backgroundColor: t.c.primary }}>
              <Txt size={12} weight={600} color="onPrimary" tabular>
                {asks(a)}
              </Txt>
            </View>
          </View>
          <View accessible accessibilityLabel={`${a.type === 'refund' ? 'Paid' : 'Bill'} ${money(from)}, ${k.word.toLowerCase()} ${money(off)}, customer pays ${money(to)}`} style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end', justifyContent: 'space-between', gap: 16 }}>
            <View style={{ gap: 1 }}>
              <Txt size={12} weight={500} color="textSecondary">{a.type === 'refund' ? 'Paid' : 'Bill'}</Txt>
              <Txt size={16} weight={600} color="textSecondary" tabular>{money2(from)}</Txt>
            </View>
            <View style={{ gap: 1 }}>
              <Txt size={12} weight={500} color="textSecondary">{k.word}</Txt>
              <Txt size={16} weight={600} color="link" tabular>− {money2(off)}</Txt>
            </View>
            <View style={{ gap: 1, alignItems: 'flex-end' }}>
              <Txt size={12} weight={500} color="textSecondary">{a.type === 'refund' ? 'Kept after refund' : 'Customer pays'}</Txt>
              <Txt size={24} weight={600} tabular>{money2(to)}</Txt>
            </View>
          </View>
          <View style={{ height: 4, borderRadius: 2, overflow: 'hidden', backgroundColor: t.c.primaryLine }}>
            <View style={{ width: `${keep}%`, height: 4, borderRadius: 2, backgroundColor: t.c.primary }} />
          </View>
          {isDiscount && given ? (
            <Txt size={11} weight={500} color="textSecondary" tabular>
              Discounts given today: {given.count ? `${given.count}, ${money(given.amount)} before tax` : 'none yet'}
            </Txt>
          ) : null}
        </View>

        {change && waiting && decides && isDiscount ? (
            <Enter>
              <View style={[{ gap: 14, padding: 18, borderRadius: 18 }, t.edge]}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                  <Txt size={15} weight={600} style={{ flex: 1 }}>
                    Give a different discount
                  </Txt>
                  <DeskLink title="Keep what was asked" tone="textSecondary" onPress={() => setChange(null)} />
                </View>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end', gap: 14 }}>
                  <Groove choice label="Kind of discount" options={[{ value: 'pct', label: '%', said: 'Percentage' }, { value: 'amount', label: '₹', said: 'Fixed amount' }]} value={change.type} onChange={(type) => setChange((c) => ({ ...c, type, value: '' }))} style={{ marginBottom: 4 }} />
                  <TextField label={change.type === 'amount' ? 'Discount amount (₹)' : 'Discount (%)'} value={change.value} onChangeText={(v) => setChange((c) => ({ ...c, value: v.replace(/[^0-9.]/g, '') }))} keyboardType="decimal-pad" maxLength={8} error={tooMuch ? (change.type === 'amount' ? `More than ${money(order.subtotal)}` : 'More than 100%') : undefined} style={{ width: 200 }} />
                  <TextField label="Note" optional value={change.note} onChangeText={(note) => setChange((c) => ({ ...c, note }))} placeholder="Birthday offer" maxLength={150} style={{ flex: 1, minWidth: 200 }} />
                </View>
              </View>
            </Enter>
        ) : null}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          {!change && waiting && decides && isDiscount ? <DeskLink title="Approve a different amount" onPress={() => setChange({ type: p.type || 'pct', value: String(pct ?? ''), note: '' })} /> : null}
          <DeskLink title="Open the full bill" onPress={() => router.push(`/payments/bill/${order.id}`)} />
        </View>
      </FieldScroll>

      {waiting && decides ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8, paddingHorizontal: 16, borderTopWidth: 1, borderTopColor: t.c.line }}>
          <Txt size={12} weight={500} color="textSecondary" style={{ flex: 1 }}>
            {isDiscount ? `Approving tells ${first} and applies the discount to ${refOf(a)}.` : a.type === 'refund' ? `Approving tells ${first} and records the refund on ${refOf(a)}.` : `Approving tells ${first} and takes the dish off ${refOf(a)}.`}
          </Txt>
          <DeskButton variant="danger" title="Reject" onPress={() => deciding.decline(a)} style={{ minWidth: 110 }} />
          <DeskButton
            variant="primary"
            glyph={deciding.hasPin ? 'check' : undefined}
            disabled={!!chosen && (!(chosen.value > 0) || tooMuch)}
            title={!deciding.hasPin ? 'Set your PIN first' : chosen ? `Approve · ${chosen.type === 'amount' ? money(chosen.value) : `${chosen.value}%`}` : `Approve · ${money(a.type === 'refund' ? off : to)}`}
            onPress={() => deciding.approve(a, chosen ? { override: differs ? chosen : undefined, reason: change.note?.trim() } : null)}
            style={{ minWidth: 190 }}
          />
        </View>
      ) : null}
    </>
  );
}

//   first  the request to open with (its own address, /payments/approval/12)
export function Approvals({ first }) {
  const t = useTheme();
  const now = useNow();
  const pending = useLive((s) => s.approvals);
  const synced = useLive((s) => s.synced);
  const orders = useLive((s) => s.orders);
  const areas = useLive((s) => s.areas);
  const floors = useLive((s) => s.floors);
  const tables = useLive((s) => s.tables);
  const user = useAuth((s) => s.user);
  const [decided, setDecided] = useState([]);
  const [kind, setKind] = useState('all');
  const [query, setQuery] = useState('');
  const [newest, setNewest] = useState(true);
  const [filter, setFilter] = useState(NO_FILTER);
  const [filtering, setFiltering] = useState(false);
  const [chosen, setChosen] = useState(first ?? null);
  const [folded, setFolded] = useState(false);
  const deciding = useApprovals();

  useFocusEffect(
    useCallback(() => {
      api('/approvals')
        .then((r) => setDecided(r.approvals))
        .catch(() => {});
    }, [pending.length]) // eslint-disable-line react-hooks/exhaustive-deps
  );

  const words = query.trim().toLowerCase();
  const orderOf = (a) => orders.find((o) => o.id === a.order_id);
  const areaOf = (a) => orderOf(a)?.area_id ?? areas.find((x) => x.name === a.area_name)?.id ?? null;
  const within = (list, choice) =>
    list.filter((a) => (!choice.areaIds || choice.areaIds.includes(areaOf(a))) && (!words || [approvalPlace(a), a.table_label, a.order_number, a.requested_by_name, a.item_name, a.customer_name, a.customer_phone].some((x) => x != null && String(x).toLowerCase().includes(words))));
  const found = within(pending, filter);
  const isKind = (a) => kind === 'all' || a.type === kind;
  const by = (field) => (a, b) => (newest ? 1 : -1) * (new Date(b[field]) - new Date(a[field]));
  const waiting = found.filter(isKind).sort(by('created_at'));
  const done = within(decided, filter).filter((d) => isKind(d) && !pending.some((x) => x.id === d.id)).sort(by('decided_at'));
  const listed = [...waiting, ...done];
  // The one that was chosen stays open after it is decided; otherwise the first in the list.
  const open = chosen && (listed.some((a) => a.id === chosen) || chosen === first) ? chosen : (listed[0]?.id ?? null);
  const kinds = ['discount', 'cancel', 'void', 'refund'].filter((x) => x === 'discount' || x === 'cancel' || kind === x || found.some((a) => a.type === x));
  const picked = areas.filter((a) => filter.areaIds?.includes(a.id));
  const areaName = picked.length === 1 ? picked[0].name : picked.length ? `${picked.length} areas` : 'All areas';
  const card = (a) => <RequestCard key={a.id} a={a} order={orderOf(a)} on={a.id === open} now={now} onPick={setChosen} />;

  return (
    <Screen fixed tight header={<AppHeader title="Approvals" crumbs={[{ label: 'Payments & checkout', href: '/payments' }, { label: 'Approvals' }]} />}>
      <View style={{ flex: 1, minHeight: 0, gap: 8 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <SearchField value={query} onChangeText={setQuery} placeholder="Search table, bill, waiter or phone" short="Search" filter={areas.length > 1 ? { on: filterCount(filter), onPress: () => setFiltering(true) } : undefined} style={{ flex: 1, minHeight: 40, paddingVertical: 0, borderRadius: 13 }} />
          {areas.length > 1 ? (
            <Press onPress={() => setFiltering(true)} accessibilityRole="button" accessibilityLabel={`Dining area: ${areaName}. Change`} style={({ hovered }) => [{ height: 40, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14, borderRadius: 13, backgroundColor: hovered ? t.c.fill : t.c.card }, t.edge, t.outline]}>
              <Glyph name="tables" size={15} color="primary" />
              <Txt size={13} weight={600}>{areaName}</Txt>
              <Glyph name="chevron-down" size={14} color="textSecondary" />
            </Press>
          ) : null}
        </View>
        <Groove
          label="Kind of request"
          height={34}
          value={kind}
          onChange={setKind}
          options={[{ value: 'all', label: `All ${found.length}` }, ...kinds.map((x) => ({ value: x, label: `${KINDS[x].many} ${found.filter((a) => a.type === x).length}` }))]}
        />
        {!synced ? (
          <ListState loading rowHeight={150} />
        ) : listed.length === 0 && !open ? (
          pending.length ? (
            <NoMatch title="No requests match" onClear={() => { setQuery(''); setKind('all'); setFilter(NO_FILTER); }} />
          ) : (
            <ListState empty art="slip" title="Nothing waiting" text="Discount, cancel, void and refund requests appear here the moment they are made." />
          )
        ) : (
          <View style={{ flex: 1, minHeight: 0, flexDirection: 'row', gap: 14 }}>
            {folded ? null : (
              <Enter style={{ width: 300, minHeight: 0, gap: 6 }}>
                <View style={{ minHeight: 28, flexDirection: 'row', alignItems: 'center', gap: 6, paddingLeft: 4, paddingRight: 10 }}>
                  <Txt size={14} weight={600} accessibilityRole="header" style={{ flex: 1 }}>
                    Approval requests ({waiting.length})
                  </Txt>
                  <TextToggle title={newest ? 'Newest first' : 'Oldest first'} label={`${newest ? 'Newest' : 'Oldest'} first. Change the order`} up={!newest} onPress={() => setNewest((v) => !v)} />
                </View>
                <ScrollView keyboardShouldPersistTaps="handled" style={{ flex: 1 }} contentContainerStyle={{ gap: 7, paddingRight: 6, paddingBottom: 8 }}>
                  {waiting.map(card)}
                  {waiting.length === 0 ? (
                    <Txt size={13} weight={500} color="textSecondary" style={{ paddingHorizontal: 4, paddingVertical: 8 }}>
                      Nothing is waiting for you.
                    </Txt>
                  ) : null}
                  {done.length ? (
                    <Txt size={13} weight={600} color="textSecondary" style={{ paddingHorizontal: 4, paddingTop: 8 }}>
                      Decided in the last day
                    </Txt>
                  ) : null}
                  {done.map(card)}
                </ScrollView>
              </Enter>
            )}
            <View style={{ flex: 1, minWidth: 0 }}>
              <FoldHandle folded={folded} onPress={() => setFolded((v) => !v)} what="requests" />
              <View style={[{ flex: 1, borderRadius: t.radius.card, backgroundColor: t.c.card, overflow: 'hidden' }, t.lift, t.outline]}>{open ? <Request key={open} id={open} row={listed.find((a) => a.id === open)} deciding={deciding} now={now} /> : null}</View>
            </View>
          </View>
        )}
      </View>
      {user?.has_pin === false && pending.length ? <Notice tone="warning" icon="shield-lock-outline" title="Set your Manager PIN first" text="Approving needs a PIN only you know." style={{ marginTop: 12 }} /> : null}
      <TableFilterSheet visible={filtering} onClose={() => setFiltering(false)} value={filter} onApply={setFilter} floors={floors} areas={areas} tables={tables} kinds={false} noun="request" countOf={(choice) => within(pending, choice).length} perArea={(id) => pending.filter((a) => areaOf(a) === id).length} />
      {deciding.sheets}
    </Screen>
  );
}
