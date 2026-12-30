// A waiter's orders on a tablet (boards TabOrders, TabOrderServed): the list at the left, the open one
// beside it with everything that can be done to it. The list's rules are the phone's (useWaiterOrders).
import { useEffect, useState } from 'react';
import { useTablet } from '../../lib/tablet';
import { useNow } from '../../lib/useNow';
import { ORDER_STAGES, useWaiterOrders } from '../../lib/useWaiterOrders';
import { orderLabel } from '../../lib/format';
import { Screen } from '../../components/Screen';
import { AppHeader } from '../../components/AppHeader';
import { Txt } from '../../components/Txt';
import { SearchField } from '../../components/Lists';
import { ListState } from '../../components/Feedback';
import { NoOrders, OrderCard } from '../../components/OrderCard';
import { CardGrid, LinePills, TabColumns, TabHead } from '../../components/Tab';
import { OrderPanel } from './OrderPanel';

const LINE = { all: 'quietLine', done: 'textSecondary' }; // on a white pill; the phone's groove has others

//   id  the order the address names (given-orders/12): it is open, and the trail says so
export function TabOrders({ id = null }) {
  const wide = useTablet() === 'wide';
  const now = useNow();
  const list = useWaiterOrders();
  const { synced, open, visible, stage, query } = list;
  // The open order stays the same until somebody taps another, narrows the list or searches. It never
  // changes by itself: an order that moves up the list must not slip under a finger on its way to a button.
  const [openId, setOpenId] = useState(id);
  const first = visible[0]?.id ?? null;
  useEffect(() => {
    if (openId === null && first !== null) setOpenId(first);
  }, [openId, first]);
  useEffect(() => {
    if (openId !== null && first !== null && !visible.some((o) => o.id === openId)) setOpenId(first);
  }, [stage, query]); // eslint-disable-line react-hooks/exhaustive-deps

  const opened = open.find((o) => o.id === openId);
  const crumbs = [
    { label: 'Tables', href: '/new-order/tables' },
    id ? { label: 'Orders', href: '/given-orders' } : { label: 'Orders' },
    id ? { label: opened ? orderLabel(opened) : 'Order' } : null,
  ].filter(Boolean);
  const panel = (width) => <OrderPanel key={openId} id={openId} title="Order preview" width={width} slide onGone={() => setOpenId(null)} />;

  return (
    <Screen fixed header={<AppHeader crumbs={crumbs} />}>
      <TabHead
        title="Orders"
        right={
          synced ? (
            <Txt size={12} weight={500} color="textSecondary" tabular>
              {open.length} active
            </Txt>
          ) : null
        }
      />
      <SearchField value={query} onChangeText={list.setQuery} placeholder="Search item name or table name" label="Search orders" style={{ marginTop: 12 }} />
      <LinePills
        label="Stage"
        options={ORDER_STAGES.map((s) => ({ value: s.key, label: s.label, count: list.count(s.key), line: LINE[s.key] ?? s.line }))}
        value={stage}
        onChange={list.setStage}
        style={{ marginTop: 12 }}
      />
      <TabColumns width={wide ? 412 : 402} panel={openId !== null && (open.length > 0 || id) ? panel : null}>
        {(columns) =>
          !synced ? (
            <ListState loading rows={3} rowHeight={122} />
          ) : visible.length === 0 ? (
            <NoOrders none={open.length === 0} searching={list.searching} />
          ) : (
            <CardGrid items={visible} columns={columns} render={(order) => <OrderCard order={order} now={now} short={wide} chosen={order.id === openId} onPress={() => setOpenId(order.id)} style={{ flex: 1 }} />} />
          )
        }
      </TabColumns>
    </Screen>
  );
}
