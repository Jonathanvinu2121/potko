// The floor of a waiter on a tablet (boards TabHome, TabHomePreview, TabHomeSeat and TabTableActions to
// TabTableSplitDone): the dining areas as tabs, the plan of the open one filling the page, and beside it
// the order of the table that was tapped.
//   Tap a busy table   its order opens beside the plan; tap it again to close it
//   Tap a free table   asks how many guests sit down, then the menu
//   Hold a table       Transfer and Merge, pages of their own; Split, a dialog over the floor
// What was done to a table is told in a bar under the plan, with Undo.
import { useEffect, useRef, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { useIsFocused, useLocalSearchParams, useRouter } from 'expo-router';
import { useLive } from '../../store/live';
import { useFloorNote } from '../../store/floorNote';
import { useNow } from '../../lib/useNow';
import { useTablet } from '../../lib/tablet';
import { tableName } from '../../lib/format';
import { usePlaceNames } from '../../lib/places';
import { useWaiterFloor } from '../../lib/useWaiterFloor';
import { groupLabel } from '../../lib/units';
import { TABLES_PATHS } from '../../lib/paths';
import { Screen } from '../../components/Screen';
import { AppHeader } from '../../components/AppHeader';
import { EmptyState } from '../../components/EmptyState';
import { Skeleton } from '../../components/Skeleton';
import { FloorFilter } from '../../components/FloorFilter';
import { FloorPlan } from '../../components/FloorPlan';
import { TableSheet } from '../../components/TableSheet';
import { SplitParts } from '../../components/SplitParts';
import { AreaPicker } from '../../components/AreaPicker';
import { FOOT_ROOM } from '../../components/MoveFoot';
import { TabHead } from '../../components/Tab';
import { SeatDialog } from './SeatDialog';
import { SplitDialog } from './SplitDialog';
import { OrderPanel } from './OrderPanel';
import { DoneBar } from './DoneBar';

const BAR = 80; // the bar under the plan, with the space over it

export function TabTables() {
  const held = useTablet();
  const now = useNow();
  const router = useRouter();
  const orders = useLive((s) => s.orders);
  const tables = useLive((s) => s.tables);
  const [room, setRoom] = useState(0); // how high the plan may be
  const [openId, setOpenId] = useState(null); // the table whose order stands beside the plan
  const [splitId, setSplitId] = useState(null); // the table that is being split
  const floor = useWaiterFloor({ onBusy: (table) => setOpenId((id) => (id === table.id ? null : table.id)) });
  const { areas, area } = floor;
  // The order may be paid or moved from another screen while it is open here.
  const open = openId ? tables.find((x) => x.id === openId && x.order_id && x.area_id === area?.id) : null;
  const close = () => setOpenId(null);

  // The address of the split page leads here on a tablet (see SplitTable).
  const asked = Number(useLocalSearchParams().split) || null;
  useEffect(() => {
    if (!asked) return;
    setSplitId(asked);
    router.setParams({ split: undefined });
  }, [asked]); // eslint-disable-line react-hooks/exhaustive-deps
  // Reached that way the table may stand in another area than the one shown.
  const splitArea = splitId ? tables.find((x) => x.id === splitId)?.area_id : null;
  useEffect(() => {
    if (splitArea && splitArea !== area?.id) floor.showArea(splitArea);
  }, [splitArea]); // eslint-disable-line react-hooks/exhaustive-deps

  const placeOf = usePlaceNames();
  const turnTo = (place) => {
    close();
    floor.setFilter('all');
    floor.picker.onChange(place);
  };

  // What was just done here. The tables leave the bar's room free where they can, so none of them moves when
  // it comes; on a crowded floor the last ones scroll, and the table it is about comes into sight.
  const note = useFloorNote((s) => s.note);
  const done = note && floor.onPlan.some((x) => note.tableIds.includes(x.id)) ? note : null;
  const focused = useIsFocused();
  useEffect(() => {
    if (done && focused) useFloorNote.setState({ shown: true });
  }, [done, focused]);
  const scroll = useRef(null);
  const top = useRef(0);
  const showTold = (told) =>
    setTimeout(() => {
      const seen = room - BAR;
      if (told.bottom + 10 > top.current + seen) scroll.current?.scrollTo({ y: told.bottom + 10 - seen, animated: true });
      else if (told.top - 10 < top.current) scroll.current?.scrollTo({ y: Math.max(0, told.top - 10), animated: true });
    }, 60);

  // How many dishes stand ready at the pass for each order, written on its table.
  const ready = new Map(orders.map((o) => [o.id, o.items.filter((i) => i.status === 'ready').reduce((n, i) => n + i.qty, 0)]));
  const onPlan = floor.onPlan.map((x) => (x.order_id && ready.get(x.order_id) ? { ...x, order_ready: ready.get(x.order_id) } : x));
  // The table a dialog or the panel is about is ringed on the plan and named under the title.
  const sheet = floor.sheetTable;
  const about = sheet ?? floor.seating?.table ?? (splitId ? tables.find((x) => x.id === splitId) : null) ?? open;
  const sub = about
    ? `${[placeOf(area?.id), tableName(groupLabel(about))].filter(Boolean).join(' · ')}${sheet ? ' held' : ''}`
    : done
      ? placeOf(area.id)
      : floor.counts[floor.filter] === 0 && floor.filter !== 'all'
        ? `No ${floor.filter} tables here right now`
        : `${areas.length === 1 ? `${area.name} · ` : ''}Tap a table to see its order, hold it to split, merge or transfer it`;

  return (
    <Screen fixed header={<AppHeader crumbs={[{ label: 'New order', href: '/new-order' }, { label: 'Dine-in' }]} />}>
      <TabHead title="Tables" sub={sub} />
      <AreaPicker {...floor.picker} free={floor.freeIn} onChange={turnTo} style={{ marginTop: 12 }} />
      <View style={{ height: 12 }} />
      <FloorFilter floor={floor} />
      <View style={{ flex: 1, minHeight: 0, marginTop: 12 }} onLayout={(e) => setRoom(Math.floor(e.nativeEvent.layout.height))}>
        <View style={{ flex: 1, minHeight: 0, flexDirection: 'row', gap: 14 }}>
          <View style={{ flex: 1, minWidth: 0 }}>
            {!floor.synced || !room ? (
              <Skeleton height={room || 480} radius={22} />
            ) : floor.here.length === 0 ? (
              <EmptyState art="table" title={areas.length === 0 ? 'No tables assigned to you' : 'No tables in this area'} text="Ask your manager to assign you tables." />
            ) : (
              <ScrollView
                ref={scroll}
                onScroll={(e) => {
                  top.current = e.nativeEvent.contentOffset.y;
                }}
                scrollEventThrottle={32}
                keyboardShouldPersistTaps="handled"
                showsVerticalScrollIndicator={false}
              >
                <FloorPlan fill={room - 2 - (done ? BAR : 0)} spare={FOOT_ROOM - (done ? BAR : 0)} brief tables={onPlan} now={now} selectedId={about?.id} onPress={floor.tap} onLongPress={floor.hold} isTaken={floor.isTaken} busyId={floor.busyId} dim={floor.dim} showAmount={false} notes="bar" onTold={showTold} />
              </ScrollView>
            )}
          </View>
          {open ? <OrderPanel key={open.order_id} id={open.order_id} title="Table preview" width={held === 'wide' ? 400 : 358} onClose={close} /> : null}
        </View>
        {done ? <DoneBar note={done} /> : null}
      </View>

      <TableSheet table={sheet} onClose={floor.closeSheet} paths={TABLES_PATHS} onSplit={setSplitId} />
      <SplitParts floor={floor} now={now} paths={TABLES_PATHS} onSplit={setSplitId} />
      <SplitDialog tableId={splitId} onClose={() => setSplitId(null)} />
      <SeatDialog floor={floor} />
    </Screen>
  );
}
