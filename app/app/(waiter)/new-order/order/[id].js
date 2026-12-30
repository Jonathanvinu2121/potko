import OrderStatus from '../../given-orders/[id]';

// An order opened by tapping its table on the Floor Plan. The same screen as in Orders, kept inside
// this tab so Back returns to the tables (as the manager's Tables tab does), and its path says so.
const TABLES = { label: 'Floor Plan', href: '/new-order/tables' };

export default function TableOrder() {
  return <OrderStatus above={TABLES} />;
}
