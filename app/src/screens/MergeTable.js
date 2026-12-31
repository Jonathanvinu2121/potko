import { useEffect, useState } from 'react';
import { useAuth, useCan } from '../store/auth';
import { useLive } from '../store/live';
import { send } from '../lib/ws';
import { toast } from '../store/toast';
import { tellFloor } from '../store/floorNote';
import { tableAllowed } from '../lib/access';
import { useLeave } from '../lib/desk';
import { useTablet } from '../lib/tablet';
import { useSeesBills } from '../lib/prices';
import { usePlaceNames, usePlaceWord } from '../lib/places';
import { groupLabel } from '../lib/units';
import { joinTables, mergeParts, named, partsOf, seatsOf } from '../lib/tableMoves';
import { listed, money, plural } from '../lib/format';
import { Screen } from '../components/Screen';
import { AppHeader } from '../components/AppHeader';
import { EmptyState } from '../components/EmptyState';
import { ConfirmSheet } from '../components/ConfirmSheet';
import { PartsOnFloor, PickRow } from '../components/FloorPlan';
import { MoveFoot, MovePage } from '../components/MoveFoot';

// Merge tables (boards TableMerge, Mark 2, and TabTableMerge), in the two ways a floor does it:
//   opened on a whole table   its dining area on the plan: tap free tables to join them to it for one
//                             party (T4 + T1 + T2). The order and the bill stay on the first table. A
//                             table where guests already sit can be joined too: their bills become one,
//                             which is asked first, because it cannot be taken apart again.
//   opened on a split table   its parts side by side: tap the ones to put together. Free parts simply
//                             give their seats back.
// A bill that has been paid is never folded into another.
//   above  the page to go back to when this one was opened from a link
export function MergeTable({ tableId, above }) {
  const held = useTablet();
  const userId = useAuth((s) => s.user?.id);
  const access = useAuth((s) => s.user?.access);
  const manageAll = useCan('orders.manage');
  const seesBills = useSeesBills();
  const tables = useLive((s) => s.tables);
  const orders = useLive((s) => s.orders);
  const placeOf = usePlaceNames();
  const placeWord = usePlaceWord();
  const manyPlaces = useLive((s) => s.areas.filter((a) => a.active !== false).length > 1);
  const leave = useLeave(above);
  const [picked, setPicked] = useState(null); // ids; null until something was tapped
  const [preview, setPreview] = useState(null);
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const asked = tables.find((x) => x.id === tableId);
  const start = asked?.joined_to_id ? tables.find((x) => x.id === asked.joined_to_id) : asked;
  const parentId = start?.status === 'split' ? start.id : start?.parent_table_id;
  const parent = parentId ? tables.find((x) => x.id === parentId) : null;
  const parts = parentId ? partsOf(tables, parentId) : [];
  const joining = !parentId;

  // Why a table cannot be part of this, or null when it can. A request that waits for a manager only
  // matters when its bill would be folded into another one.
  const block = (x) => {
    if (x.order_status === 'paid') return 'Already paid';
    if (x.order_id) {
      if (!manageAll && x.order_waiter_id !== userId) return `Served by ${x.order_waiter_name ?? 'another waiter'}`;
      const order = orders.find((o) => o.id === x.order_id);
      if (order?.paid_total > 0) return 'A payment was already taken';
      const alone = joining ? !start.order_id : !parts.some((p) => p.id !== x.id && p.order_id);
      if (order?.pending_approvals?.length > 0 && !alone) return 'An approval is pending';
    } else if (x.locked_by && x.locked_by !== userId && !manageAll) return `Taken by ${x.locked_by_name}`;
    return null;
  };

  const area = joining && start ? tables.filter((x) => x.active && x.area_id === start.area_id) : [];
  const others = area.filter((x) => x.id !== start?.id && !x.parent_table_id && !x.joined_to_id && x.status !== 'split' && (manageAll || tableAllowed(access, x)));
  const choices = joining ? others : parts;
  // Parts are all chosen at first: putting the whole table together is what this is for.
  const chosen = (picked ?? (joining ? [] : parts.map((p) => p.id))).filter((id) => choices.some((x) => x.id === id && !block(x)));
  const all = joining ? [start, ...others].filter(Boolean) : parts;
  const ids = joining && start ? [start.id, ...chosen] : chosen;
  // The table that keeps the bill leads; the server says which when two of them have one.
  const leadId = ids.length > 1 && preview?.table && ids.includes(preview.table.id) ? preview.table.id : ids[0];
  const picks = [leadId, ...tables.map((x) => x.id).filter((id) => ids.includes(id) && id !== leadId)].map((id) => all.find((x) => x.id === id)).filter(Boolean);
  const key = ids.join(',');
  const parties = picks.filter((x) => x.order_id).length;

  // What will happen comes from the server, so it is exactly what will be saved.
  useEffect(() => {
    setPreview(null);
    if (busy || ids.length < 2) return undefined;
    let current = true;
    send('table.merge', { tableIds: ids, preview: true })
      .then((p) => current && setPreview(p))
      .catch((err) => current && setPreview({ error: err.message }));
    return () => {
      current = false;
    };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!start || (!joining && parts.length < 2)) {
    return (
      <Screen header={<AppHeader crumb="Merge" title="Merge Tables" back onBack={leave} />}>
        <EmptyState art="table" title="Nothing to merge" text="This table is whole again already. Go back to the tables." />
      </Screen>
    );
  }

  const toggle = (id) => setPicked(chosen.includes(id) ? chosen.filter((x) => x !== id) : [...chosen, id]);
  // How a table looks: note is the one line of a phone's tile; word and line are the two of a tablet's
  // card, where a table that is not chosen says what it always does.
  const tile = (x) => {
    const why = block(x);
    const seated = x.order_id ? (x.order_guests ? plural(x.order_guests, 'guest') : 'Occupied') : null;
    const name = named(groupLabel(x));
    if (why) return { state: 'off', note: x.order_id ? 'Occupied' : 'Taken', said: `${name}. ${why}`, onPress: () => toast(`${name}: ${why.toLowerCase()}.`, { icon: 'information-outline' }) };
    const on = chosen.includes(x.id);
    const main = on && joining && x.id === leadId;
    const sits = seated ?? plural(seatsOf(x), 'seat');
    return { state: on ? 'on' : seated ? 'busy' : 'can', note: main ? 'Main' : sits, word: main ? 'Main table' : on ? (joining ? 'Added' : 'Chosen') : undefined, line: x.order_id && !x.order_guests ? undefined : sits, said: `${name}, ${seated ?? `free, ${plural(seatsOf(x), 'seat')}`}`, onPress: () => toggle(x.id) };
  };
  const onPlan = (picked_) => {
    const x = (picked_.joined_to_id && area.find((y) => y.id === picked_.joined_to_id)) || picked_;
    const sits = x.order_guests ? plural(x.order_guests, 'guest') : plural(seatsOf(x), 'seat');
    if (x.id === start.id) return { state: 'start', note: leadId === x.id ? 'Main' : sits, word: leadId === x.id ? 'Main table' : 'Added', line: sits };
    if (x.status === 'split' || x.parent_table_id) return { state: 'off', note: 'Split' };
    return others.some((y) => y.id === x.id) ? tile(x) : { state: 'off', note: 'Occupied' };
  };

  const total = preview?.merged && parties > 1 && seesBills ? ` of ${money(preview.merged.total)}` : '';
  const seats = picks.reduce((n, x) => n + seatsOf(x), 0);
  const together = picks.map((x) => groupLabel(x)).join(' + ');
  const enough = ids.length > 1;
  const whole = !joining && ids.length === parts.length;

  const merge = async () => {
    setBusy(true);
    try {
      const told = joining ? await joinTables(picks) : await mergeParts({ parent, parts, chosen: picks });
      setAsking(false);
      leave();
      tellFloor(told);
    } catch (err) {
      setBusy(false);
      setAsking(false);
      toast(err.message, { icon: 'alert-circle-outline', tone: 'error', duration: 5000 });
    }
  };

  const people = picks.reduce((n, x) => n + (x.order_guests ?? 0), 0);
  const dishes = picks.reduce((n, x) => n + (x.order_item_count ?? 0), 0);
  const seatedToo = joining && others.some((x) => x.order_id && !block(x));
  const place = joining ? placeOf(start.area_id) : null;
  return (
    <MovePage
      crumb="Merge"
      title={joining ? `Merge with ${named(groupLabel(start))}` : `Merge ${named(parent.label)}`}
      sub={!joining ? 'Tap the parts to put together' : `${place ? `${place} · tap` : 'Tap'} free tables${seatedToo ? ', or guests who share this bill' : ' to join them'}`}
      hint={joining ? `Tap free tables${seatedToo ? ', or guests who share this bill,' : ''} to join them. Everyone shares one order and one bill.` : undefined}
      leave={leave}
      strip={joining && manyPlaces && place ? { name: place, text: `merge works within one ${placeWord}` } : null}
      plan={joining && choices.length ? { tables: area, pick: onPlan } : null}
      foot={
        choices.length === 0 ? null : (
          <MoveFoot
            what={enough ? together : joining ? 'Tap a table to join it' : 'Tap two parts or more'}
            sum={enough ? preview?.error ?? `${plural(seats, 'seat')} · ${whole ? 'one table' : `${held && !total ? 'one order · ' : ''}one bill${total}`}` : null}
            onCancel={leave}
            warn={enough && !!preview?.error}
            title={enough ? `Merge ${ids.length} ${joining ? 'tables' : 'parts'}` : 'Merge tables'}
            disabled={!enough || !!preview?.error || (parties > 1 && !preview)}
            busy={busy && !asking}
            onPress={() => (parties > 1 ? setAsking(true) : merge())}
          />
        )
      }
    >
      {choices.length === 0 ? (
        <EmptyState art="table" title="No other table here" text="Only tables in the same dining area can be merged." />
      ) : joining ? null : held ? (
        <PartsOnFloor parts={parts} pick={tile} />
      ) : (
        <PickRow tiles={parts.map((p) => ({ key: p.id, label: p.label, ...tile(p) }))} />
      )}
      <ConfirmSheet
        visible={asking}
        title="Put them on one bill?"
        text={`${listed(picks.map((x) => named(groupLabel(x))))}: ${[people ? plural(people, 'guest') : null, plural(dishes, 'item'), preview?.merged && seesBills ? money(preview.merged.total) : null].filter(Boolean).join(' · ')}. Their orders become one, and that cannot be undone.`}
        confirmLabel={`Merge ${ids.length} ${joining ? 'tables' : 'parts'}`}
        busy={busy}
        onConfirm={merge}
        onClose={() => setAsking(false)}
      />
    </MovePage>
  );
}
