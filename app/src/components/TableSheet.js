import { useState } from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { useTheme } from '../theme';
import { useAuth, useCan } from '../store/auth';
import { useLive } from '../store/live';
import { tellFloor } from '../store/floorNote';
import { toast } from '../store/toast';
import { send } from '../lib/ws';
import { useSeesBills } from '../lib/prices';
import { useTablet } from '../lib/tablet';
import { usePlaceWord } from '../lib/places';
import { minutesSince, useNow } from '../lib/useNow';
import { TABLE_STATUS } from '../lib/orders';
import { groupLabel } from '../lib/units';
import { mergeParts, named, partsOf, seatsOf, separateTables } from '../lib/tableMoves';
import { elapsed, money, plural, tableName } from '../lib/format';
import { Press } from '../theme/motion';
import { BottomSheet } from './BottomSheet';
import { Button } from './Button';
import { Glyph } from './Glyph';
import { DialogHead } from './Tab';
import { Txt, Title } from './Txt';

const DOT = { free: 'amber', ready: 'success', paid: 'success' };
// On a tablet the state is written in its colour, as on the plan.
const WORD = { free: ['Free', 'amberInk'], ready: ['Ready', 'successText'], needs_payment: ['Bill asked', 'orangeInk'], paid: ['Paid', 'successText'] };

// What can be done with a table, opened by holding it (board TableActions, Mark 2): Transfer, Merge,
// Split, Cancel. Only table operations: the order itself opens with a tap on the table. Only what the
// table's state allows is offered. Two rows appear only when they are the one way forward: Close Table
// once the bill is paid, and Separate Tables for tables merged for one party. On a waiter's tablet it is
// a dialog with a card for each (board TabTableActions).
//   paths    where each action leads for this role: { split(tableId), merge(tableId), transfer(orderId) }
//   onSplit  opens the split over the page, where it is a dialog: gets the table's id
export function TableSheet({ table, onClose, paths, onSplit }) {
  const t = useTheme();
  const held = useTablet();
  const now = useNow();
  const placeWord = usePlaceWord();
  const router = useRouter();
  const userId = useAuth((s) => s.user?.id);
  const manageAll = useCan('orders.manage');
  const mayClose = useCan('tables.close');
  const seesBills = useSeesBills();
  // (A store selector must hand back the same thing when nothing changed, so the list is filtered here.)
  const tables = useLive((s) => s.tables);
  const [busy, setBusy] = useState(false);

  if (!table) return <BottomSheet visible={false} onClose={onClose} />;

  const status = TABLE_STATUS[table.status] ?? TABLE_STATUS.free;
  const hasOrder = !!table.order_id;
  const mayAct = manageAll || (hasOrder ? table.order_waiter_id === userId : !table.locked_by || table.locked_by === userId);
  const paid = table.order_status === 'paid';
  const isPart = !!table.parent_table_id;
  const siblings = isPart ? partsOf(tables, table.parent_table_id) : [];
  // Two parts with one party or none: nothing to choose, so they go together at once (with Undo).
  const simple = siblings.length === 2 && siblings.filter((p) => p.order_id || (p.locked_by && p.locked_by !== userId)).length < 2;
  // The party stays together when a table is split, so a table its guests fill cannot be split.
  const full = !isPart && hasOrder && table.order_guests >= table.seats;
  const joined = table.joined || [];
  const name = named(groupLabel(table));
  const go = (path) => () => {
    onClose();
    router.push(path);
  };
  const split = () => {
    onClose();
    onSplit(table.id);
  };
  const run = (work) => async () => {
    setBusy(true);
    try {
      const told = await work();
      onClose();
      if (told?.tableIds) tellFloor(told);
      else toast(told, { tone: 'success' });
    } catch (err) {
      toast(err.message, { icon: 'alert-circle-outline', tone: 'error', duration: 4000 });
    } finally {
      setBusy(false);
    }
  };

  const rows = !mayAct
    ? []
    : [
        hasOrder && { glyph: 'transfer', title: 'Transfer', text: held ? 'Move guests, order and bill to another table' : 'Move guests to another table', onPress: go(paths.transfer(table.order_id)) },
        {
          glyph: 'merge',
          title: 'Merge',
          text: paid ? 'A paid bill cannot be merged' : isPart ? `Make ${tableName(table.parent_label)} one table again` : held ? `Join free tables ${placeWord === 'floor' ? 'on this floor' : 'in this area'} to ${name}` : 'Join free tables to this one',
          off: paid || (isPart && siblings.length < 2),
          here: simple,
          onPress: simple ? run(() => mergeParts({ parent: tables.find((x) => x.id === table.parent_table_id), parts: siblings, chosen: siblings })) : go(paths.merge(table.id)),
        },
        joined.length === 0 && {
          glyph: 'split-table',
          title: 'Split',
          text: isPart
            ? `${tableName(table.parent_label)} is in ${plural(siblings.length, 'part')}: change the seats`
            : table.seats < 2
              ? 'This table has one seat'
              : full
                ? `No free seats: the ${plural(table.order_guests, 'guest')} fill all ${plural(table.seats, 'seat')}`
                : held ? `Make 2 or 3 smaller tables from ${name}` : 'Make 2 or 3 smaller tables',
          off: !isPart && (table.seats < 2 || full),
          onPress: onSplit ? split : go(paths.split(table.id)),
        },
        joined.length > 0 && { glyph: 'apart', title: 'Separate Tables', text: `Free ${joined.map((j) => tableName(j.label)).join(', ')}${hasOrder ? `; the order stays on ${tableName(table.label)}` : ''}`, here: true, onPress: run(() => separateTables(table)) },
        paid && mayClose && {
          glyph: 'check-circle',
          title: 'Close Table',
          text: 'The guests have left: free the table',
          here: true,
          onPress: run(async () => {
            await send('order.close', { orderId: table.order_id });
            return `${name} closed and free again`;
          }),
        },
      ].filter(Boolean);

  const guests = table.order_guests ? plural(table.order_guests, 'guest') : plural(seatsOf(table), 'seat');
  const bill = seesBills && table.order_total > 0 ? money(table.order_total) : null;
  const [word, wordColor] = WORD[table.status] ?? ['Occupied', 'link'];
  const facts = held ? [guests, table.order_created_at ? elapsed(minutesSince(table.order_created_at, now)) : null, bill] : [status.short, guests, bill];
  const written = facts.filter(Boolean).join(' · ');
  return (
    <BottomSheet
      visible
      width={460}
      onClose={busy ? () => {} : onClose}
      title={
        held ? (
          <DialogHead
            mark={groupLabel(table)}
            tint={table.status === 'free' ? 'fill' : table.status === 'ready' ? 'successTint' : 'primaryTint'}
            title={name}
            sub={
              <>
                <Txt size={13} weight={600} color={wordColor}>
                  {word}
                </Txt>
                {` · ${written}`}
              </>
            }
          />
        ) : undefined
      }
      footer={<Button title="Cancel" variant={held ? 'secondary' : 'soft'} disabled={busy} onPress={onClose} style={held ? { height: 56, borderRadius: 18 } : undefined} />}
    >
      {held ? null : (
        <View style={{ gap: 6 }}>
          <Title accessibilityRole="header">{name}</Title>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: t.c[DOT[table.status] ?? 'primary'] }} />
            <Txt size={13} weight={500} color="textSecondary" tabular style={{ flexShrink: 1 }}>
              {written}
            </Txt>
          </View>
        </View>
      )}
      {mayAct ? null : (
        <Txt color="textSecondary" style={{ paddingTop: held ? 0 : 16 }}>
          {hasOrder ? `Only ${table.order_waiter_name ?? 'the waiter serving it'} or a manager can change this table.` : `${table.locked_by_name ?? 'Another waiter'} is seating guests here.`}
        </Txt>
      )}
      <View style={held ? { gap: 10 } : { marginTop: 10 }}>
        {rows.map((row, i) => (
          <ActionRow key={row.title} {...row} first={i === 0} card={!!held} busy={busy} />
        ))}
      </View>
    </BottomSheet>
  );
}

// One of them: a row between fine lines, on a tablet a card of its own.
function ActionRow({ glyph, title, text, off, here, onPress, first, card, busy }) {
  const t = useTheme();
  const still = off || busy;
  const box = card ? 52 : 44;
  return (
    <Press
      scale={0.98}
      onPress={onPress}
      disabled={still}
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${text}`}
      accessibilityState={{ disabled: !!still }}
      aria-disabled={!!still}
      style={({ pressed }) =>
        card
          ? [{ minHeight: 76, flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 11, paddingLeft: 12, paddingRight: 16, borderRadius: 20, borderWidth: 1, borderColor: t.c.cardLine, backgroundColor: pressed ? t.c.fill : t.c.card }, t.outline]
          : { minHeight: 72, flexDirection: 'row', alignItems: 'center', gap: 16, paddingVertical: 10, borderTopWidth: first ? 0 : 1, borderTopColor: t.c.fill, opacity: pressed ? 0.6 : 1 }
      }
    >
      <View style={{ width: box, height: box, borderRadius: card ? 16 : 14, alignItems: 'center', justifyContent: 'center', backgroundColor: t.c.fill }}>
        <Glyph name={glyph} size={card ? 22 : 20} color={off ? 'off' : 'text'} />
      </View>
      <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
        <Txt size={card ? 17 : 16} weight={600} color={off ? 'textSecondary' : 'text'}>
          {title}
        </Txt>
        <Txt size={13} weight={500} color={card ? 'textSecondary' : 'hint'}>
          {text}
        </Txt>
      </View>
      {here || off ? null : <Glyph name="chevron-right" size={18} color="off" />}
    </Press>
  );
}
