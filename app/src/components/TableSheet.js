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
import { TABLE_STATUS } from '../lib/orders';
import { groupLabel } from '../lib/units';
import { mergeParts, named, partsOf, seatsOf, separateTables } from '../lib/tableMoves';
import { money, plural, tableName } from '../lib/format';
import { Press } from '../theme/motion';
import { BottomSheet } from './BottomSheet';
import { Button } from './Button';
import { Glyph } from './Glyph';
import { Txt, Title } from './Txt';

const DOT = { free: 'amber', ready: 'success', paid: 'success' };

// What can be done with a table, opened by holding it (board TableActions, Mark 2): Transfer, Merge,
// Split, Cancel. Only table operations: the order itself opens with a tap on the table. Only what the
// table's state allows is offered. Two rows appear only when they are the one way forward: Close Table
// once the bill is paid, and Separate Tables for tables merged for one party.
//   paths    where each action leads for this role: { split(tableId), merge(tableId), transfer(orderId) }
export function TableSheet({ table, onClose, paths }) {
  const t = useTheme();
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
        hasOrder && { glyph: 'transfer', title: 'Transfer', text: 'Move guests to another table', onPress: go(paths.transfer(table.order_id)) },
        {
          glyph: 'merge',
          title: 'Merge',
          text: paid ? 'A paid bill cannot be merged' : isPart ? `Make ${tableName(table.parent_label)} one table again` : 'Join free tables to this one',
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
                : 'Make 2 or 3 smaller tables',
          off: !isPart && (table.seats < 2 || full),
          onPress: go(paths.split(table.id)),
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

  const facts = [status.short, table.order_guests ? plural(table.order_guests, 'guest') : plural(seatsOf(table), 'seat'), seesBills && table.order_total > 0 ? money(table.order_total) : null].filter(Boolean).join(' · ');
  return (
    <BottomSheet visible onClose={busy ? () => {} : onClose} footer={<Button title="Cancel" variant="secondary" disabled={busy} onPress={onClose} />}>
      <View style={{ gap: 6 }}>
        <Title accessibilityRole="header">{name}</Title>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: t.c[DOT[table.status] ?? 'primary'] }} />
          <Txt size={13} weight={500} color="textSecondary" tabular style={{ flexShrink: 1 }}>
            {facts}
          </Txt>
        </View>
      </View>
      {mayAct ? null : (
        <Txt color="textSecondary" style={{ paddingTop: 16 }}>
          {hasOrder ? `Only ${table.order_waiter_name ?? 'the waiter serving it'} or a manager can change this table.` : `${table.locked_by_name ?? 'Another waiter'} is seating guests here.`}
        </Txt>
      )}
      <View style={{ marginTop: 10 }}>
        {rows.map((row, i) => {
          const off = row.off || busy;
          return (
            <Press
              key={row.title}
              scale={0.98}
              onPress={row.onPress}
              disabled={off}
              accessibilityRole="button"
              accessibilityLabel={`${row.title}. ${row.text}`}
              accessibilityState={{ disabled: !!off }}
              aria-disabled={!!off}
              style={({ pressed }) => ({ minHeight: 72, flexDirection: 'row', alignItems: 'center', gap: 16, paddingVertical: 10, borderTopWidth: i ? 1 : 0, borderTopColor: t.c.fill, opacity: pressed ? 0.6 : 1 })}
            >
              <View style={{ width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: t.c.fill }}>
                <Glyph name={row.glyph} size={20} color={row.off ? 'off' : 'text'} />
              </View>
              <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
                <Txt size={16} weight={600} color={row.off ? 'textSecondary' : 'text'}>
                  {row.title}
                </Txt>
                <Txt size={13} weight={500} color="hint">
                  {row.text}
                </Txt>
              </View>
              {row.here || row.off ? null : <Glyph name="chevron-right" size={18} color="off" />}
            </Press>
          );
        })}
      </View>
    </BottomSheet>
  );
}
