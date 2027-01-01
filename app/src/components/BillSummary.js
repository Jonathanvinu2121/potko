import { View } from 'react-native';
import { money, money2, plural } from '../lib/format';
import { itemCount, billOff } from '../lib/orders';
import { Line } from './Lists';
import { Dash } from './Card';
import { Txt } from './Txt';

// The money on a bill, top to bottom, exactly as the server worked it out:
// items total, discount, service charge, taxable value, each tax line, round off, total.
// The lines above the total are quiet and written with two decimals, so the column lines up on the
// decimal point; the total stands under a dashed line. `bill` is an order, or a preview with the
// same fields.
//   huge  the total of the bill being settled, in the largest size
export function BillSummary({ bill, items, totalLabel = 'Total amount', huge }) {
  const n = items ?? (bill.items ? itemCount(bill) : null);
  const hasDiscount = bill.discount_amount > 0;
  const dishes = hasDiscount && bill.items ? bill.discount_amount - billOff(bill) : 0;
  const whole = hasDiscount ? bill.discount_amount - dishes : 0;
  // "Discount (10%)" for a percentage; a fixed amount also says what share of the items it is.
  const share = bill.subtotal > 0 ? Math.round((whole / bill.subtotal) * 1000) / 10 : 0;
  const discountLabel = !hasDiscount ? 'Discount' : bill.discount_type !== 'amount' && bill.discount_value ? `Discount (${bill.discount_value}%)` : `Discount (fixed · ${share}% of items)`;
  const showTaxable = hasDiscount || bill.service_charge > 0 || bill.taxable !== bill.subtotal;
  return (
    <View>
      <Line soft label={n === null ? 'Items total' : `Items total (${plural(n, 'item')})`} value={money2(bill.subtotal)} />
      {dishes > 0 ? <Line soft label="Item discounts" value={`− ${money2(dishes)}`} tone="link" /> : null}
      {whole > 0 ? <Line soft label={discountLabel} value={`− ${money2(whole)}`} tone="link" /> : null}
      {bill.service_charge > 0 ? <Line soft label="Service charge" value={money2(bill.service_charge)} /> : null}
      {showTaxable ? <Line soft label="Taxable value" value={money2(bill.taxable)} /> : null}
      {(bill.tax_lines || []).map((line) => (
        <Line soft key={line.label} label={line.label} value={money2(line.amount)} />
      ))}
      {bill.round_off ? <Line soft label="Round off" value={`${bill.round_off > 0 ? '+ ' : '− '}${money2(Math.abs(bill.round_off))}`} /> : null}
      <Dash />
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingTop: 2 }}>
        <Txt size={16} weight={600} style={{ flex: 1 }}>
          {totalLabel}
        </Txt>
        <Txt size={huge ? 32 : 22} weight={600} tabular numberOfLines={1} adjustsFontSizeToFit>
          {money(bill.total)}
        </Txt>
      </View>
    </View>
  );
}
