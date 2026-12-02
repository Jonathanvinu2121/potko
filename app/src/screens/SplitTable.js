import { useEffect, useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useTheme } from '../theme';
import { useLive } from '../store/live';
import { send } from '../lib/ws';
import { toast } from '../store/toast';
import { plural, tableName } from '../lib/format';
import { TABLE_STATUS } from '../lib/orders';
import { Screen } from '../components/Screen';
import { AppHeader } from '../components/AppHeader';
import { Txt, H, Small } from '../components/Txt';
import { Icon } from '../components/Icon';
import { Group, Card } from '../components/Card';
import { Head, ListRow, Tile } from '../components/Rows';
import { Button } from '../components/Button';
import { Stepper } from '../components/Stepper';
import { EmptyState } from '../components/EmptyState';
import { Notice, Success } from '../components/Feedback';
import { TablePiece } from '../components/TableGraphic';

const MAX_PARTS = 12;
const numberOf = (label) => Number(String(label).slice(String(label).lastIndexOf('.') + 1)) || 0;

// Shares `total` out over `count` parts as evenly as possible: 5 over 2 = [3, 2].
const even = (total, count) => Array.from({ length: count }, (_, i) => Math.floor(total / count) + (i < total % count ? 1 : 0));

// The names the parts will have: kept parts keep theirs, new ones take the lowest free number.
function namesFor(parent, parts) {
  const used = new Set(parts.filter((p) => p.label).map((p) => numberOf(p.label)));
  return parts.map((p) => {
    if (p.label) return p.label;
    let n = 1;
    while (used.has(n)) n += 1;
    used.add(n);
    return `${parent.label}.${n}`;
  });
}

// What can be split, from who sits where (the server checks the same):
//   nobody seated     every part gets at least one seat: 2 parts up to the table's seats
//   a party seated    the party stays together on the first part with exactly its seats, and
//                     only the free seats make further parts: 4 seats with 2 guests can be
//                     2 + 2 or 2 + 1 + 1, never four parts; a full table cannot be split
//   already split     a part with guests keeps at least their seats; the free seats are shared again
function seatingOf(parent, existing, party) {
  if (existing.length > 0) {
    const need = existing.map((p) => (p.order_id ? Math.max(1, p.order_guests || 1) : 1));
    const lastHeld = existing.reduce((last, p, i) => (p.order_id || p.locked_by ? i : last), -1);
    const least = Math.max(2, lastHeld + 1);
    const most = Math.min(MAX_PARTS, existing.length + parent.seats - need.reduce((a, b) => a + b, 0));
    return { least, most, minOf: (i) => need[i] ?? 1 };
  }
  if (party > 0) return { least: 2, most: Math.min(MAX_PARTS, 1 + parent.seats - party), minOf: (i) => (i === 0 ? party : 1) };
  return { least: 2, most: Math.min(MAX_PARTS, parent.seats), minOf: () => 1 };
}

// Split Table, in three steps:
//   1 Choose count   "How many tables do you want to split into?", each choice with its seats
//                    (2 + 1 + 1), and the chosen one drawn seat by seat
//   2 Seats          the seats of each new table: the party's table is fixed, the free seats
//                    can be moved between the others; "Free seats assigned: 2 of 2"
//   3 Success        "Table Split Successfully!", each new table with View Order or Take Order
// The dishes already ordered stay with the party on the first part (T2.1).
// Opened on a table that is already split, it re-cuts the parts by seats.
//   orderPath(id)   where "View Order" leads for this role
//   onSeat(table)   waiter screens: take the order for a new party at a free part
export function SplitTable({ tableId, orderPath, onSeat }) {
  const t = useTheme();
  const router = useRouter();
  const tables = useLive((s) => s.tables);
  const synced = useLive((s) => s.synced);
  const asked = tables.find((x) => x.id === tableId);
  const parent = asked?.parent_table_id ? tables.find((x) => x.id === asked.parent_table_id) : asked;
  const existing = useMemo(
    () => (parent?.status === 'split' ? tables.filter((x) => x.parent_table_id === parent.id).sort((a, b) => numberOf(a.label) - numberOf(b.label)) : []),
    [tables, parent]
  );
  const again = existing.length > 0;
  // The party at the table now. An order without a guest count asks for it here.
  const seated = !again && !!parent?.order_id;
  const counted = seated && parent.order_guests > 0;
  const [told, setTold] = useState(1);
  const party = !seated ? 0 : counted ? parent.order_guests : told;
  const plan = parent ? seatingOf(parent, existing, party) : null;
  const options = plan ? Array.from({ length: Math.max(0, plan.most - plan.least + 1) }, (_, i) => plan.least + i) : [];

  const [step, setStep] = useState('count');
  const [count, setCount] = useState(null);
  const [shares, setShares] = useState([]);
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (count !== null || !parent) return;
    setCount(again ? existing.length : 2);
  }, [count, parent, again, existing]);

  if (!parent || parent.seats < 2) {
    return (
      <Screen header={<AppHeader title="Split Table" back />}>
        {synced ? <EmptyState art="table" title={parent ? 'This table has one seat' : 'This table is no longer there'} text="Go back to the tables." /> : null}
      </Screen>
    );
  }

  const chosen = options.includes(count) ? count : options[0] ?? 2;
  const names = namesFor(parent, Array.from({ length: chosen }, (_, i) => (again && existing[i] ? { label: existing[i].label } : {})));
  const guestsAt = (i) => (again ? (existing[i]?.order_id ? existing[i].order_guests || 0 : 0) : i === 0 ? party : 0);
  const heldAt = (i) => (again ? !!existing[i]?.order_id : i === 0 && seated);
  const statusAt = (i) => (again ? existing[i]?.status ?? 'free' : i === 0 && seated ? parent.status : 'free');

  // The seats each part starts with: the party's exactly, the free seats shared evenly; on a split
  // table the parts keep their seats, and seats are taken from or given to the free parts.
  const startFor = (n) => {
    if (!again) return party > 0 ? [party, ...even(parent.seats - party, n - 1)] : even(parent.seats, n);
    const list = Array.from({ length: n }, (_, i) => existing[i]?.seats ?? 1);
    let diff = parent.seats - list.reduce((a, b) => a + b, 0);
    for (let i = n - 1; i >= 0 && diff !== 0; i -= 1) {
      if (diff > 0) {
        if (!existing[i]?.order_id || i === 0) { list[i] += diff; diff = 0; }
      } else {
        const take = Math.min(-diff, list[i] - plan.minOf(i));
        list[i] -= take;
        diff += take;
      }
    }
    if (diff > 0) list[n - 1] += diff;
    return list;
  };

  const assigned = shares.reduce((a, b) => a + b, 0);
  const ok = assigned === parent.seats && shares.length === chosen && shares.every((n, i) => n >= plan.minOf(i)) && (again || party === 0 || shares[0] === party);

  const toAssign = () => {
    setShares(startFor(chosen));
    setStep('assign');
  };

  const create = async () => {
    setBusy(true);
    try {
      const parts = shares.map((n, i) => ({ ...(again && existing[i] ? { id: existing[i].id } : {}), seats: n }));
      if (seated && !counted) parts[0].guests = party;
      const answer = await send('table.split', { tableId: parent.id, parts });
      setResult(answer);
      setStep('done');
    } catch (err) {
      toast(err.message, { icon: 'alert-circle-outline', tone: 'error', duration: 4000 });
    } finally {
      setBusy(false);
    }
  };

  const subtitle = [tableName(parent.label), plural(parent.seats, 'seat'), party ? plural(party, 'guest') : again ? `split into ${plural(existing.length, 'part')}` : null].filter(Boolean).join(' · ');

  // The new tables, drawn seat by seat. `under(i)` puts something under each.
  const drawing = (seats, under) => (
    <Card style={{ borderRadius: t.radius.big, paddingVertical: 24, flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', columnGap: 10, rowGap: 22 }}>
      {names.map((name, i) => {
        const guests = guestsAt(i);
        return (
          <View key={name} style={{ flexGrow: 1, flexBasis: names.length > 2 ? 92 : 120, maxWidth: 220, alignItems: 'center', gap: 12 }}>
            <TablePiece
              loose
              label={name}
              seats={seats[i] ?? 0}
              status={statusAt(i)}
              guests={heldAt(i) ? guests || undefined : 0}
              note={under ? undefined : guests ? plural(guests, 'guest') : plural(seats[i] ?? 0, 'free seat')}
              height={78}
              room={names.length > 2 ? 92 : 130}
            />
            {under ? under(i) : null}
          </View>
        );
      })}
    </Card>
  );

  // ---------- 3 Success ----------
  if (step === 'done' && result) {
    // The answer names each part by table_id; the live table (with its guests) is used when it is there.
    const made = (result.parts || []).map((p) => tables.find((x) => x.id === p.table_id) ?? { id: p.table_id, label: p.table_label, seats: p.seats, order_id: p.order_id ?? null });
    return (
      <Screen narrow header={<AppHeader crumb="Split Table" />} footer={<Button title="Done" onPress={() => router.back()} />}>
        <Success title="Table Split Successfully!" text={`${tableName(parent.label)} has been split into ${plural(made.length, 'table')}.`}>
          <Group inset={78}>
            {made.map((part) => {
              const open = part.order_id ? () => router.push(orderPath(part.order_id)) : onSeat ? () => onSeat(part) : undefined;
              const word = part.order_id ? 'View Order' : 'Take Order';
              return (
                <ListRow
                  key={part.id}
                  left={<Tile text={part.label} tone={part.order_id ? (TABLE_STATUS[part.status] ?? TABLE_STATUS.order_placed).tile : 'plain'} />}
                  title={part.label}
                  sub={part.order_id && part.order_guests ? `${plural(part.order_guests, 'guest')} · ${plural(part.seats, 'seat')}` : part.order_id ? plural(part.seats, 'seat') : plural(part.seats, 'free seat')}
                  right={
                    open ? (
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                        <Txt weight={600}>{word}</Txt>
                        <Icon name="chevron-right" size={18} />
                      </View>
                    ) : null
                  }
                  label={open ? `${part.label}. ${word}` : part.label}
                  onPress={open}
                />
              );
            })}
          </Group>
        </Success>
      </Screen>
    );
  }

  // ---------- 2 Seats ----------
  if (step === 'assign') {
    const free = parent.seats - (party > 0 && !again ? party : 0);
    const shared = party > 0 && !again ? assigned - shares[0] : assigned;
    return (
      <Screen
        header={<AppHeader title="Split Table" subtitle={subtitle} back onBack={() => setStep('count')} />}
        footer={<Button title="Create Split Tables" disabled={!ok} loading={busy} onPress={create} />}
      >
        <Txt color="textSecondary" style={{ paddingHorizontal: 4, paddingBottom: 16 }}>
          {party > 0 && !again ? 'The guests keep their table. Share the free seats between the new tables.' : 'Assign number of seats to each new table.'}
        </Txt>
        {drawing(shares, (i) => {
          const guests = guestsAt(i);
          const fixed = !again && party > 0 && i === 0;
          return (
            <View style={{ alignItems: 'center', justifyContent: 'center', gap: fixed ? 2 : 6, minHeight: 70 }}>
              {fixed ? (
                <H color="primary" tabular>
                  {plural(party, 'guest')}
                </H>
              ) : (
                <Stepper compact name={`seats at ${names[i]}`} value={shares[i] ?? 1} min={plan.minOf(i)} max={parent.seats} onChange={(n) => setShares((list) => list.map((v, x) => (x === i ? n : v)))} />
              )}
              <Small center>{fixed ? 'seated together' : guests ? `seats · ${plural(guests, 'guest')} here` : 'seats'}</Small>
            </View>
          );
        })}
        <View accessible accessibilityLiveRegion="polite" style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 8, paddingTop: 16 }}>
          <Icon name={ok ? 'check' : 'alert-outline'} size={20} color={ok ? 'success' : 'warning'} />
          <Txt weight={600} color={ok ? 'success' : 'warning'} tabular style={{ flex: 1 }}>
            {party > 0 && !again ? `Free seats assigned: ${shared} of ${free}` : `Seats assigned: ${assigned} of ${parent.seats}`}
          </Txt>
        </View>
        <Small style={{ paddingHorizontal: 8, paddingTop: 8 }}>
          {party > 0 && !again
            ? `The ${plural(party, 'guest')} stay together on ${tableName(names[0])} with their order. The free seats become new tables for other guests.`
            : again
              ? 'A table with guests keeps at least as many seats as its guests. Every part needs at least one seat.'
              : 'Every part needs at least one seat.'}
        </Small>
      </Screen>
    );
  }

  // ---------- 1 Choose count ----------
  const full = options.length === 0;
  const start = full ? [] : startFor(chosen);
  return (
    <Screen header={<AppHeader title="Split Table" subtitle={subtitle} back />} footer={<Button title="Next" disabled={full} onPress={toAssign} />}>
      {seated && !counted ? (
        <Group style={{ marginBottom: 20 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 10, paddingLeft: 16, paddingRight: 10 }}>
            <Icon name="account-group-outline" size={20} color="textSecondary" />
            <H style={{ flex: 1 }}>How many guests are seated?</H>
            <Stepper name="guests" value={told} min={1} max={parent.seats} onChange={setTold} />
          </View>
        </Group>
      ) : null}
      {full ? (
        <>
          <Notice tone="warning" icon="account-group-outline" title="No free seats to split off" text={`The ${plural(party, 'guest')} at ${tableName(parent.label)} fill all ${plural(parent.seats, 'seat')}. A table can be split only when some of its seats are free.`} />
          <Small style={{ paddingHorizontal: 8, paddingTop: 12 }}>Move the party to a bigger table, or free a seat first.</Small>
        </>
      ) : (
        <>
          <Head title="How many tables do you want to split into?" icon="call-split" />
          <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, paddingTop: 18, paddingBottom: 20 }}>
            {options.map((n) => {
              const selected = n === chosen;
              const seats = startFor(n);
              return (
                <Pressable
                  key={n}
                  onPress={() => setCount(n)}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: selected }}
                  aria-checked={selected}
                  accessibilityLabel={`${n} tables, ${seats.join(' plus ')} seats`}
                  style={({ pressed }) => ({
                    flexGrow: 1,
                    flexBasis: 96,
                    paddingVertical: 14,
                    paddingHorizontal: 14,
                    borderRadius: t.radius.button,
                    borderWidth: 2.5,
                    borderColor: selected ? t.c.ink : t.name === 'contrast' ? t.c.line : 'transparent',
                    backgroundColor: pressed ? t.c.fill : t.c.card,
                  })}
                >
                  <Txt size={30} weight={700} tabular>
                    {n}
                  </Txt>
                  <Small>tables</Small>
                  <Small tabular>{seats.join(' + ')}</Small>
                </Pressable>
              );
            })}
          </View>
          {drawing(start)}
        </>
      )}
      {full ? null : (
        <Small style={{ paddingHorizontal: 8, paddingTop: 14 }}>
          {party > 0
            ? `The ${plural(party, 'guest')} stay together on ${tableName(`${parent.label}.1`)}. The ${plural(parent.seats - party, 'free seat')} can make ${plan.most === 2 ? 'one more table' : `up to ${plan.most - 1} more tables`}.`
            : again
              ? 'Tables with guests keep at least their seats; the free seats can be shared out again.'
              : `You can split up to ${plural(plan.most, 'table')} based on the table capacity (${parent.seats}).`}
        </Small>
      )}
    </Screen>
  );
}
