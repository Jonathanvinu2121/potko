import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { useTheme } from '../theme';
import { useLive } from '../store/live';
import { toast } from '../store/toast';
import { tellFloor } from '../store/floorNote';
import { useLeave } from '../lib/desk';
import { useTablet } from '../lib/tablet';
import { named, partsOf, splitTable } from '../lib/tableMoves';
import { plural, tableName } from '../lib/format';
import { Screen } from '../components/Screen';
import { AppHeader } from '../components/AppHeader';
import { Txt, H } from '../components/Txt';
import { Glyph } from '../components/Glyph';
import { Group } from '../components/Card';
import { Segments } from '../components/Kit';
import { Stepper } from '../components/Stepper';
import { EmptyState } from '../components/EmptyState';
import { Notice } from '../components/Feedback';
import { PartsOnFloor } from '../components/FloorPlan';
import { MoveFoot } from '../components/MoveFoot';
import { Press } from '../theme/motion';

const MAX_PARTS = 12;
const numberOf = (label) => Number(String(label).slice(String(label).lastIndexOf('.') + 1)) || 0;
const add = (list) => list.reduce((a, b) => a + b, 0);

// Shares `total` out over `count` parts as evenly as possible: 5 over 2 = [3, 2].
const even = (total, count) => Array.from({ length: count }, (_, i) => Math.floor(total / count) + (i < total % count ? 1 : 0));

// The names the parts will have: kept parts keep theirs, new ones take the lowest free number.
function namesFor(parent, parts, count) {
  const used = new Set(parts.slice(0, count).map((p) => numberOf(p.label)));
  return Array.from({ length: count }, (_, i) => {
    if (parts[i]) return parts[i].label;
    let n = 1;
    while (used.has(n)) n += 1;
    used.add(n);
    return `${parent.label}.${n}`;
  });
}

// What can be split, from who sits where (the server checks the same):
//   nobody seated     every part gets at least one seat: 2 parts up to the table's seats
//   a party seated    the party stays together on the first part, which has at least their seats, and
//                     only the free seats make further parts: 4 seats with 2 guests can be 2 + 2 or
//                     2 + 1 + 1, never four parts; a full table cannot be split
//   already split     a part with guests keeps at least their seats; the free seats are shared again
function seatingOf(parent, parts, party) {
  if (parts.length > 0) {
    const need = parts.map((p) => (p.order_id ? Math.max(1, p.order_guests || 1) : 1));
    const lastHeld = parts.reduce((last, p, i) => (p.order_id || p.locked_by ? i : last), -1);
    return { least: Math.max(2, lastHeld + 1), most: Math.min(MAX_PARTS, parts.length + parent.seats - add(need)), minOf: (i) => need[i] ?? 1 };
  }
  if (party > 0) return { least: 2, most: Math.min(MAX_PARTS, 1 + parent.seats - party), minOf: (i) => (i === 0 ? party : 1) };
  return { least: 2, most: Math.min(MAX_PARTS, parent.seats), minOf: () => 1 };
}

// The seats each part starts with. A party gets its seats in pairs (3 guests: 4 seats) while that
// leaves a seat for every other part; the rest is shared evenly. On a table that is split already the
// parts keep their seats, and seats come from or go to the free ones.
function seatsFor(parent, parts, party, count, minOf) {
  if (!parts.length) {
    if (!party) return even(parent.seats, count);
    const own = Math.max(party, Math.min(party + (party % 2), parent.seats - (count - 1)));
    return [own, ...even(parent.seats - own, count - 1)];
  }
  const list = Array.from({ length: count }, (_, i) => parts[i]?.seats ?? 1);
  let diff = parent.seats - add(list);
  for (let i = count - 1; i >= 0 && diff !== 0; i -= 1) {
    if (diff > 0) {
      if (!parts[i]?.order_id || i === 0) {
        list[i] += diff;
        diff = 0;
      }
    } else {
      const take = Math.min(-diff, list[i] - minOf(i));
      list[i] -= take;
      diff += take;
    }
  }
  if (diff > 0) list[count - 1] += diff;
  return list;
}

// Split a table by seats (board TableSplit, Mark 2): how many tables, and the seats of each. A seat
// given to one table is taken from another, so they always add up to the table's own seats. The party
// stays together with its order on the first table; the others are free for new guests. The floor then
// shows the new tables, with Undo. On a tablet they are drawn beside the list while the seats are shared.
// Opened on a table that is already split, it shares the seats out again.
//   above  the page to go back to when this one was opened from a link
export function SplitTable({ tableId, above }) {
  const t = useTheme();
  const held = useTablet();
  const tables = useLive((s) => s.tables);
  const synced = useLive((s) => s.synced);
  const leave = useLeave(above);
  const [wanted, setWanted] = useState(null); // how many tables; null until chosen
  const [given, setGiven] = useState(null); // their seats, once somebody changed them
  const [told, setTold] = useState(1); // how many guests, for an order that does not say
  const [busy, setBusy] = useState(false);
  const asked = tables.find((x) => x.id === tableId);
  const parent = asked?.parent_table_id ? tables.find((x) => x.id === asked.parent_table_id) : asked;

  if (!parent || parent.seats < 2) {
    return (
      <Screen header={<AppHeader crumb="Split" title="Split Table" back onBack={leave} />}>
        {synced ? <EmptyState art="table" title={parent ? 'This table has one seat' : 'This table is no longer there'} text="Go back to the tables." /> : null}
      </Screen>
    );
  }

  const parts = parent.status === 'split' ? partsOf(tables, parent.id) : [];
  const again = parts.length > 0;
  const seated = !again && !!parent.order_id;
  const counted = seated && parent.order_guests > 0;
  const party = !seated ? 0 : counted ? parent.order_guests : told;
  const { least, most, minOf } = seatingOf(parent, parts, party);
  const full = most < least;
  const count = Math.max(least, Math.min(most, wanted ?? (again ? parts.length : 2)));
  const fresh = full ? [] : seatsFor(parent, parts, party, count, minOf);
  const seats = given?.length === count && given.every((n, i) => n >= minOf(i)) ? given : fresh;
  const names = namesFor(parent, parts, count);
  const changed = !again || count !== parts.length || seats.some((n, i) => n !== parts[i].seats);

  // A seat more here is a seat less at the next table that can spare one, and the other way round.
  const others = (i) => Array.from({ length: count - 1 }, (_, k) => (i + 1 + k) % count);
  const giver = (i) => others(i).find((k) => seats[k] > minOf(k));
  const change = (i, n) => {
    const step = n > seats[i] ? 1 : -1;
    const other = step > 0 ? giver(i) : others(i)[0];
    if (other !== undefined) setGiven(seats.map((v, k) => (k === i ? v + step : k === other ? v - step : v)));
  };
  const choose = (n) => {
    setWanted(n);
    setGiven(null);
  };

  const what = (i) => {
    const part = parts[i];
    if (again && part) return part.order_id ? `${part.order_guests ? plural(part.order_guests, 'guest') : 'Guests'} seated` : part.locked_by ? `Taken by ${part.locked_by_name}` : 'Free';
    return i === 0 && seated ? 'Keeps the current order' : 'Free for new guests';
  };

  const split = async () => {
    setBusy(true);
    try {
      const list = seats.map((n, i) => ({ ...(parts[i] ? { id: parts[i].id } : {}), seats: n }));
      if (seated && !counted) list[0].guests = party;
      const done = await splitTable({ parent, parts: list, before: parts });
      leave();
      tellFloor(done);
    } catch (err) {
      setBusy(false);
      toast(err.message, { icon: 'alert-circle-outline', tone: 'error', duration: 4000 });
    }
  };

  // Two or three tables are one tap away; more are added below the list.
  const tabs = Array.from({ length: Math.min(3, most) - least + 1 }, (_, i) => least + i);
  if (!tabs.includes(count)) tabs.push(count);
  const fine = [plural(parent.seats, 'seat'), party ? `${plural(party, 'guest')} seated` : again ? `split into ${parts.length}` : null].filter(Boolean).join(' · ');
  const header = <AppHeader crumb="Split" title={`Split ${named(parent.label)}`} subtitle={fine} back onBack={leave} />;
  const foot = full ? null : <MoveFoot what={names.join(' + ')} sum={`${add(seats)} of ${plural(parent.seats, 'seat')}`} title={again && count === parts.length ? 'Save the seats' : `Split into ${count} tables`} disabled={!changed} busy={busy} onPress={split} />;
  const form = (
    <>
      {seated && !counted ? (
        <Group style={{ marginBottom: 16 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 72, paddingLeft: 20, paddingRight: 16 }}>
            <H style={{ flex: 1 }}>How many guests are seated?</H>
            <Stepper apart name="guests" value={told} min={1} max={parent.seats} onChange={setTold} />
          </View>
        </Group>
      ) : null}
      {full ? (
        <Notice
          tone="warning"
          icon="account-group-outline"
          title="No free seats to split off"
          text={`The ${plural(party, 'guest')} at ${tableName(parent.label)} fill all ${plural(parent.seats, 'seat')}. Move them to a bigger table, or free a seat first.`}
        />
      ) : (
        <>
          {tabs.length > 1 ? <Segments tall options={tabs.map((n) => ({ value: n, label: `${n} tables` }))} value={count} onChange={choose} /> : null}
          <View style={[{ marginTop: tabs.length > 1 ? 16 : 4, borderRadius: 24, borderWidth: 1, borderColor: t.c.track, backgroundColor: t.c.card }, t.outline]}>
            {names.map((name, i) => (
              <View key={name} style={{ minHeight: 80, flexDirection: 'row', alignItems: 'center', gap: 14, marginLeft: 20, paddingRight: 16, borderTopWidth: i ? 1 : 0, borderTopColor: t.c.line }}>
                <View style={{ flex: 1, minWidth: 0, gap: 4, paddingVertical: 12 }}>
                  <Txt size={17} weight={600} numberOfLines={1}>
                    {name}
                  </Txt>
                  <Txt size={13} weight={500} color="hint" numberOfLines={2}>
                    {what(i)}
                  </Txt>
                </View>
                <Stepper apart name={`seats at ${name}`} value={seats[i]} min={minOf(i)} max={giver(i) === undefined ? seats[i] : parent.seats} onChange={(n) => change(i, n)} />
              </View>
            ))}
            {count >= 3 && count < most ? (
              <Press onPress={() => choose(count + 1)} accessibilityRole="button" style={({ pressed }) => ({ height: 56, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderTopWidth: 1, borderTopColor: t.c.line, borderBottomLeftRadius: 24, borderBottomRightRadius: 24, backgroundColor: pressed ? t.c.fill : 'transparent' })}>
                <Glyph name="plus" size={15} color="orangeInk" />
                <Txt size={14} weight={600} color="orangeInk">
                  Add a table
                </Txt>
              </Press>
            ) : null}
          </View>
        </>
      )}
    </>
  );

  if (held) {
    // How the floor will look: who sits where stays as it is, every other part is free.
    const drawn = full ? [{ ...parent, id: 'whole' }] : names.map((name, i) => ({ ...(again && parts[i]) || (i === 0 && seated ? { ...parent, order_guests: party } : { status: 'free' }), id: name, label: name, seats: seats[i] }));
    return (
      <Screen fixed header={header}>
        <View style={{ flex: 1, minHeight: 0, gap: 16, flexDirection: held === 'wide' ? 'row' : 'column' }}>
          <View aria-hidden importantForAccessibility="no-hide-descendants" accessibilityElementsHidden style={{ flex: 1, minHeight: held === 'wide' ? 0 : 180 }}>
            <PartsOnFloor parts={drawn} />
          </View>
          <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} style={held === 'wide' ? { width: 440, flexGrow: 0, flexShrink: 0 } : { flexGrow: 0, flexShrink: 1 }}>
            {form}
          </ScrollView>
        </View>
        {foot ? <View style={{ marginTop: 12 }}>{foot}</View> : null}
      </Screen>
    );
  }
  return (
    <Screen narrow near header={header} footer={foot}>
      {form}
    </Screen>
  );
}
