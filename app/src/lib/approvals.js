import { money } from './format';

// The same, as one short sentence for a toast: "20% discount", "Cancel 1 × Paneer Tikka".
export function approvalShort(a) {
  const p = a.payload || {};
  if (a.type === 'discount') return `${p.type === 'amount' ? money(p.value) : `${p.value ?? p.pct}%`} discount${p.item ? ` on ${p.item}` : ''}`;
  if (a.type === 'refund') return `Refund of ${money(p.amount)}`;
  return `${a.type === 'void' ? 'Void' : 'Cancel'} of ${a.item_name ?? 'a dish'}`;
}

// What the PIN approves, as the line under "Enter your PIN": To approve 10% off on Table 10.
export function approvalAsk(a, where) {
  const p = a.payload || {};
  const qty = p.qty ?? a.item_qty;
  const dish = `${qty > 1 ? `${qty} × ` : ''}${a.item_name ?? 'a dish'}`;
  const what =
    a.type === 'discount'
      ? `${p.type === 'amount' ? money(p.value) : `${p.value ?? p.pct}%`} off${p.item ? ` ${p.item}` : ''}`
      : a.type === 'refund'
        ? `a refund of ${money(p.amount)}`
        : `${a.type === 'void' ? 'voiding' : 'cancelling'} ${dish}`;
  return `To approve ${what}${where ? ` on ${where}` : ''}`;
}

// The bill a request changes, before and after, for the PIN sheet: Bill #12, ₹966 → ₹773.
const ASK_GLYPH = { discount: 'tag', cancel: 'cancel-circle', void: 'receipt-x', refund: 'cash' };
export function approvalBill(a) {
  const p = a.payload || {};
  const title = a.type === 'discount' || a.type === 'refund' ? `Bill #${a.order_number}` : `Order #${a.order_number}`;
  const glyph = ASK_GLYPH[a.type] ?? 'receipt';
  if (a.type === 'refund') return p.paid != null ? { glyph, title, from: p.paid, to: Math.round((p.paid - (p.amount ?? 0)) * 100) / 100 } : { glyph, title };
  return { glyph, title, from: p.total_before ?? null, to: p.total_after ?? null };
}
