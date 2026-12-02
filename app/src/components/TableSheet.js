import { useState } from 'react';
import { View, useWindowDimensions } from 'react-native';
import { useRouter } from 'expo-router';
import { useTheme } from '../theme';
import { useAuth, useCan } from '../store/auth';
import { useLive } from '../store/live';
import { send } from '../lib/ws';
import { toast } from '../store/toast';
import { useNow, minutesSince } from '../lib/useNow';
import { TABLE_STATUS } from '../lib/orders';
import { groupLabel } from '../lib/units';
import { plural, tableName, elapsed } from '../lib/format';
import { BottomSheet } from './BottomSheet';
import { useManyFloors } from './AreaPicker';
import { Txt, Title, Small } from './Txt';
import { Button } from './Button';
import { ActionRow } from './Lists';
import { Tile, StateWord } from './Rows';

// What can be done with a table (opened by holding a table): Split Table, Merge Table, Transfer
// Table, Cancel. Only table operations: the order itself opens with a tap on the table. Only what
// the table's state allows is offered. Two rows appear only when they are the one way forward:
// Close Table once the bill is paid, and Separate Tables for tables merged for one party.
//   paths    where each action leads for this role: { split(tableId), merge(tableId), transfer(orderId) }
export function TableSheet({ table, onClose, paths }) {
  const t = useTheme();
  const router = useRouter();
  const userId = useAuth((s) => s.user?.id);
  const manageAll = useCan('orders.manage');
  const mayClose = useCan('tables.close');
  // (A store selector must hand back the same thing when nothing changed, so the list is filtered here.)
  const tables = useLive((s) => s.tables);
  const now = useNow();
  const manyFloors = useManyFloors();
  const [busy, setBusy] = useState(false);
  const { width, fontScale } = useWindowDimensions();
  const narrow = width < 350 * Math.max(1, fontScale);

  if (!table) return <BottomSheet visible={false} onClose={onClose} />;

  const status = TABLE_STATUS[table.status] ?? TABLE_STATUS.free;
  const hasOrder = !!table.order_id;
  const mayAct = manageAll || (hasOrder ? table.order_waiter_id === userId : !table.locked_by || table.locked_by === userId);
  const paid = table.order_status === 'paid';
  const isPart = !!table.parent_table_id;
  const siblings = isPart ? tables.filter((x) => x.parent_table_id === table.parent_table_id) : [];
  // The party stays together when a table is split, so a table its guests fill cannot be split.
  const full = !isPart && !!table.order_id && table.order_guests >= table.seats;
  const joined = table.joined || [];
  const seats = table.seats + joined.reduce((n, j) => n + j.seats, 0);
  const name = groupLabel(table);
  const go = (path) => {
    onClose();
    router.push(path);
  };

  const run = async (type, payload, done) => {
    setBusy(true);
    try {
      await send(type, payload);
      toast(done, { tone: 'success' });
      onClose();
    } catch (err) {
      toast(err.message, { icon: 'alert-circle-outline', tone: 'error', duration: 4000 });
    } finally {
      setBusy(false);
    }
  };
  const closeTable = () => run('order.close', { orderId: table.order_id }, `${tableName(name)} closed and free again`);
  const separate = () => run('table.unjoin', { tableId: table.id }, `${joined.map((j) => j.label).join(', ')} ${joined.length === 1 ? 'is' : 'are'} free again`);

  const minutes = table.order_created_at ? minutesSince(table.order_created_at, now) : null;
  const where = [manyFloors ? table.floor_name : null, table.area_name].filter(Boolean).join(' · ');
  const facts = [table.order_guests ? plural(table.order_guests, 'person', 'people') : plural(seats, 'seat'), minutes === null ? null : elapsed(minutes)].filter(Boolean).join(' · ');

  const rows = [
    mayAct && joined.length === 0 ? (
      <ActionRow
        key="split"
        tile={false}
        icon="call-split"
        title="Split Table"
        subtitle={
          isPart
            ? `${tableName(table.parent_label)} is in ${plural(siblings.length, 'part')}: change the split`
            : table.seats < 2
              ? 'This table has one seat'
              : full
                ? `No free seats: the ${plural(table.order_guests, 'guest')} fill all ${plural(table.seats, 'seat')}`
                : 'Split this table into multiple tables'
        }
        disabled={!isPart && (table.seats < 2 || full)}
        onPress={() => go(paths.split(table.id))}
      />
    ) : null,
    mayAct ? (
      <ActionRow
        key="merge"
        tile={false}
        icon="call-merge"
        title="Merge Table"
        subtitle={paid ? 'A paid bill cannot be merged' : isPart ? `Make ${tableName(table.parent_label)} one table again` : 'Merge with adjacent tables'}
        disabled={paid || (isPart && siblings.length < 2)}
        onPress={() => go(paths.merge(table.id))}
      />
    ) : null,
    mayAct && hasOrder ? <ActionRow key="transfer" tile={false} icon="swap-horizontal" title="Transfer Table" subtitle="Move to another table" onPress={() => go(paths.transfer(table.order_id))} /> : null,
    mayAct && joined.length > 0 ? (
      <ActionRow key="separate" tile={false} icon="link-variant-off" title="Separate Tables" subtitle={`Free ${joined.map((j) => tableName(j.label)).join(', ')}; the order stays on ${tableName(table.label)}`} chevron={false} disabled={busy} onPress={separate} />
    ) : null,
    mayAct && paid && mayClose ? (
      <ActionRow key="close" tile={false} icon="check-circle-outline" colour="success" title="Close Table" subtitle="The guests have left: free the table" chevron={false} disabled={busy} onPress={closeTable} />
    ) : null,
  ].filter(Boolean);

  return (
    <BottomSheet visible onClose={busy ? () => {} : onClose} flush footer={<Button title="Cancel" variant="secondary" disabled={busy} onPress={onClose} />}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 20, paddingBottom: 4 }}>
        <Tile text={name} tone={status.tile} size={56} />
        <View style={{ flex: 1, minWidth: 0 }}>
          {tableName(name) !== name && !isPart ? <Title accessibilityRole="header">{tableName(name)}</Title> : null}
          <Small tabular>{facts}</Small>
          {where ? <Small>{where}</Small> : null}
          {narrow ? (
            <StateWord tone={status.tone} style={{ marginTop: 4 }}>
              {status.label}
            </StateWord>
          ) : null}
        </View>
        {narrow ? null : (
          <StateWord tone={status.tone} style={{ maxWidth: '36%' }}>
            {status.label}
          </StateWord>
        )}
      </View>

      <View>
        {mayAct ? null : (
          <Txt color="textSecondary" style={{ paddingHorizontal: 20, paddingVertical: 4 }}>
            {hasOrder ? `Only ${table.order_waiter_name ?? 'the waiter serving it'} or a manager can change this table.` : `${table.locked_by_name ?? 'Another waiter'} is seating guests here.`}
          </Txt>
        )}
        {rows.map((row, index) => (
          <View key={row.key}>
            {index > 0 ? <View style={{ height: t.hair, marginLeft: 58, marginRight: 20, backgroundColor: t.c.line }} /> : null}
            <View style={{ paddingHorizontal: 4 }}>{row}</View>
          </View>
        ))}
      </View>
    </BottomSheet>
  );
}
