import { useState } from 'react';
import { useAuth, useCan } from '../store/auth';
import { useLive } from '../store/live';
import { toast } from '../store/toast';
import { tellFloor } from '../store/floorNote';
import { areaAllowed, tableAllowed } from '../lib/access';
import { useLeave } from '../lib/desk';
import { groupLabel } from '../lib/units';
import { moveParty, named, partsOf, seatsOf } from '../lib/tableMoves';
import { plural } from '../lib/format';
import { Screen } from '../components/Screen';
import { AppHeader } from '../components/AppHeader';
import { EmptyState } from '../components/EmptyState';
import { AreaPicker, useAreaChoice } from '../components/AreaPicker';
import { MoveFoot, MovePage } from '../components/MoveFoot';
import { useTablet } from '../lib/tablet';

// Move a party to another table (boards TableTransfer, Mark 2, and TabTableTransfer): the floor plan with
// every table faded except the free ones that have room for the party. A tap picks one, the button moves them, and the
// floor says so with Undo. A table that is too small can still be picked (a child, an extra chair):
// the foot says how many seats it has.
// A party can move at any point: while ordering, while the kitchen is cooking, while eating, or after
// paying. The order, its dishes, its kitchen tickets and its bill go with them.
//   above  the page to go back to when this one was opened from a link
export function TransferTable({ orderId, above }) {
  const held = useTablet();
  const access = useAuth((s) => s.user?.access);
  const manageAll = useCan('orders.manage');
  const order = useLive((s) => s.orders.find((o) => o.id === orderId));
  const tables = useLive((s) => s.tables);
  const allAreas = useLive((s) => s.areas);
  const leave = useLeave(above);
  const [to, setTo] = useState(null);
  const [busy, setBusy] = useState(false);
  const from = order?.table_id ? tables.find((x) => x.id === order.table_id) : null;
  const areas = allAreas.filter((a) => a.active !== false && (manageAll || areaAllowed(access, a.id)));
  const choice = useAreaChoice(areas, { start: from?.area_id });
  const area = choice.area;

  if (!order || !from || ['closed', 'cancelled', 'merged'].includes(order.status)) {
    return (
      <Screen header={<AppHeader crumb="Transfer" title="Move Table" back onBack={leave} />}>
        <EmptyState art="table" title="Nothing to move" text="This table has no order any more." />
      </Screen>
    );
  }

  // Free tables this person may use: whole tables, the free parts of a split table, and tables joined
  // ahead of time (one long table).
  const free = (x) => x.active && x.status === 'free' && !x.locked_by && !x.joined_to_id && (manageAll || tableAllowed(access, x));
  const guests = order.guests || 0;
  const fits = (x) => seatsOf(x) >= guests;
  const chosen = tables.find((x) => x.id === to && free(x)) ?? null;
  const tight = chosen && !fits(chosen);
  const here = tables.filter((x) => x.active && x.area_id === area?.id);
  const freeIn = (a) => tables.filter((x) => x.area_id === a.id && free(x) && fits(x)).length;

  // How a table looks: note is the one line of a phone's tile; word and line are the two of a tablet's
  // card, where a free table says what it always does.
  const tile = (x) => ({
    role: 'radio',
    state: chosen?.id === x.id ? 'on' : fits(x) ? 'can' : 'small',
    note: plural(seatsOf(x), 'seat'),
    word: chosen?.id === x.id ? 'Selected' : fits(x) ? undefined : 'Too small',
    line: plural(seatsOf(x), 'seat'),
    said: `${named(groupLabel(x))}, free, ${plural(seatsOf(x), 'seat')}${fits(x) ? '' : ', too small'}`,
    onPress: () => setTo(chosen?.id === x.id ? null : x.id),
  });
  const pick = (picked) => {
    const x = (picked.joined_to_id && here.find((y) => y.id === picked.joined_to_id)) || picked;
    if (x.id === from.id) return { state: 'start', note: 'Now', word: 'Moving', line: guests ? plural(guests, 'guest') : plural(seatsOf(x), 'seat'), role: 'radio' };
    if (x.status === 'split') {
      // Drawn whole, for want of room: its free part that suits the party best.
      const parts = partsOf(tables, x.id).filter(free).sort((a, b) => a.seats - b.seats);
      const best = parts.find((p) => p.id === chosen?.id) ?? parts.find(fits) ?? parts[parts.length - 1];
      return best ? { ...tile(best), note: `${best.label} · ${plural(best.seats, 'seat')}`, word: best.label } : { state: 'off', note: 'Occupied', role: 'radio' };
    }
    return free(x) ? tile(x) : { state: 'off', note: 'Occupied', role: 'radio' };
  };

  const move = async () => {
    setBusy(true);
    try {
      const told = await moveParty({ orderId: order.id, from, to: chosen });
      leave();
      tellFloor(told);
    } catch (err) {
      setBusy(false);
      toast(err.message, { icon: 'alert-circle-outline', tone: 'error', duration: 5000 });
    }
  };

  const label = named(order.table_label);
  return (
    <MovePage
      crumb="Transfer"
      title={`Move ${label}`}
      sub={guests ? `${plural(guests, 'guest')} · showing tables with ${guests}+ seats` : 'Tap the free table they move to'}
      hint="Tap a free table. Order, kitchen tickets and bill move with the guests."
      leave={leave}
      picker={<AreaPicker {...choice.picker} free={freeIn} style={held ? { marginTop: 12 } : undefined} />}
      plan={{ tables: here, pick }}
      foot={
        <MoveFoot
          what={chosen ? `${groupLabel(from)} → ${groupLabel(chosen)}` : 'Tap a free table'}
          sum={tight ? `Only ${plural(seatsOf(chosen), 'seat')} for ${plural(guests, 'guest')}` : held && chosen ? [guests ? plural(guests, 'guest') : null, plural(seatsOf(chosen), 'seat'), 'order and bill move too'].filter(Boolean).join(' · ') : 'Order and bill move too'}
          warn={tight}
          onCancel={leave}
          title={chosen ? `Move to ${named(groupLabel(chosen))}` : `Move ${label}`}
          disabled={!chosen}
          busy={busy}
          onPress={move}
        />
      }
    />
  );
}
