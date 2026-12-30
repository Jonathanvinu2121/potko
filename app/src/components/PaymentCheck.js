import { View } from 'react-native';
import { methodLabel } from '../lib/orders';
import { money } from '../lib/format';
import { round2, UPI_APPS } from '../lib/useBill';
import { upiLink } from '../lib/qr';
import { BottomSheet } from './BottomSheet';
import { Button } from './Button';
import { NoteField } from './ItemSheet';
import { QrCode } from './QrCode';
import { H, Txt } from './Txt';

// Did it go through? Asked before anything but cash is recorded. A failed try is recorded too, and
// the bill stays open.
//   bill       from lib/useBill
//   reference  asks for the transaction ID here (a page that has a field for it leaves this out)
//   code       shows the UPI code to scan here (a page that had no room for it)
export function PaymentCheck({ bill, reference, code }) {
  const { checking, setChecking, busy, due, record, restaurant, order } = bill;
  const id = restaurant?.settings?.devices?.upi_id;
  const scan = code && id && checking && UPI_APPS.includes(checking.method) ? upiLink({ id, name: restaurant.name, amount: checking.amount, note: `Bill ${order.number}` }) : null;
  return (
    <BottomSheet
      visible={!!checking}
      onClose={busy ? () => {} : () => setChecking(null)}
      title={checking ? `${money(checking.amount)} by ${(checking.method === 'other' && bill.through) || methodLabel(checking.method)}` : ''}
      subtitle="Confirm only when the payment has gone through. A failed try is recorded and the bill stays open."
      footer={
        <View style={{ gap: 10 }}>
          <Button title="Payment received" icon="check" loading={busy === 'pay'} disabled={busy === 'failed'} onPress={() => record(checking.method, checking.amount, { part: checking.part })} />
          <Button title="Payment failed" icon="close" variant="secondary" loading={busy === 'failed'} disabled={busy === 'pay'} onPress={() => record(checking.method, checking.amount, { part: checking.part, failed: true })} />
        </View>
      }
    >
      {scan ? (
        <View style={{ alignItems: 'center', gap: 10, paddingVertical: 4 }}>
          <QrCode text={scan} label={`UPI code for ${money(checking.amount)} to ${id}`} size={150} pad={12} logo={34} radius={20} />
          <Txt size={13} weight={600} selectable>
            {id}
          </Txt>
        </View>
      ) : null}
      {checking && checking.amount < due ? (
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 12 }}>
          <H style={{ flex: 1 }}>Left to pay after this</H>
          <Txt size={20} weight={600} tabular>
            {money(round2(due - checking.amount))}
          </Txt>
        </View>
      ) : null}
      {checking && reference ? (
        <NoteField icon="receipt" value={bill.reference} onChangeText={bill.setReference} placeholder={checking.method === 'card' ? 'Slip or approval number (optional)' : 'Transaction ID (optional)'} label="Reference" maxLength={40} low />
      ) : null}
    </BottomSheet>
  );
}
