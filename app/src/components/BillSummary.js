import { View } from 'react-native';
import { money, money2, plural } from '../lib/format';
import { itemCount } from '../lib/orders';
import { Line } from './Lists';
import { Dash } from './Card';

// The money on a bill, top to bottom, exactly as the server worked it out:
// items total, discount, service charge, taxable value, each tax line, round off, total.
// Every amount is written with two decimals, so the column lines up on the decimal point; the
// total is written large. `bill` is an order, or a preview with the same fields.
//   huge  the total of a receipt, in the largest size
export function BillSummary({ bill, items, totalLabel = 'Total Amount', huge }) {
  const n = items ?? (bill.items ? itemCount(bill) : null);
  const hasDiscount = bill.discount_amount > 0;
  // "Discount (10%)" for a percentage; a fixed amount also says what share of the items it is.
  const share = bill.subtotal > 0 ? Math.round((bill.discount_amount / bill.subtotal) * 1000) / 10 : 0;
  const discountLabel = !hasDiscount ? 'Discount' : bill.discount_type !== 'amount' && bill.discount_value ? `Discount (${bill.discount_value}%)` : `Discount (fixed · ${share}% of items)`;
  const showTaxable = hasDiscount || bill.service_charge > 0 || bill.taxable !== bill.subtotal;
  return (
    <View>
      <Line label={n === null ? 'Items total' : `Items total (${plural(n, 'item')})`} value={money2(bill.subtotal)} />
      {hasDiscount ? <Line label={discountLabel} value={`− ${money2(bill.discount_amount)}`} tone="error" /> : null}
      {bill.service_charge > 0 ? <Line label="Service charge" value={money2(bill.service_charge)} /> : null}
      {showTaxable ? <Line label="Taxable value" value={money2(bill.taxable)} /> : null}
      {(bill.tax_lines || []).map((line) => (
        <Line key={line.label} label={line.label} value={money2(line.amount)} />
      ))}
      {bill.round_off ? <Line label="Round off" value={`${bill.round_off > 0 ? '+ ' : '− '}${money2(Math.abs(bill.round_off))}`} /> : null}
      <Dash />
      <Line label={totalLabel} value={money(bill.total)} strong={!huge} huge={huge} />
    </View>
  );
}
