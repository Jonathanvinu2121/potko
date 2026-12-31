// "Split Table 4" on a tablet (board TabTableSplit): a dialog over the floor, where the table that is
// split stays in sight. What can be split, and how, is useSplit()'s to say.
//   tableId  the table, or a part of it; null: closed
import { useEffect } from 'react';
import { View } from 'react-native';
import { useTheme } from '../../theme';
import { useSeesBills } from '../../lib/prices';
import { useSplit } from '../../lib/useSplit';
import { named } from '../../lib/tableMoves';
import { money, plural } from '../../lib/format';
import { Press } from '../../theme/motion';
import { BottomSheet } from '../../components/BottomSheet';
import { Button } from '../../components/Button';
import { Glyph } from '../../components/Glyph';
import { Notice } from '../../components/Feedback';
import { Segments } from '../../components/Kit';
import { Stepper } from '../../components/Stepper';
import { DialogHead } from '../../components/Tab';
import { Txt } from '../../components/Txt';

export function SplitDialog({ tableId, onClose }) {
  if (!tableId) return <BottomSheet visible={false} onClose={onClose} />;
  return <Split key={tableId} tableId={tableId} onClose={onClose} />;
}

function Split({ tableId, onClose }) {
  const t = useTheme();
  const seesBills = useSeesBills();
  const it = useSplit(tableId, onClose);
  const gone = it.synced && !it.parent; // somebody else changed the tables meanwhile
  useEffect(() => {
    if (gone) onClose();
  }, [gone]); // eslint-disable-line react-hooks/exhaustive-deps
  const close = it.busy ? () => {} : onClose;
  if (!it.parent) return <BottomSheet visible={false} onClose={onClose} />;

  const { parent } = it;
  const facts = [...(it.facts ?? [plural(parent.seats, 'seat')]), seesBills && parent.order_total > 0 ? money(parent.order_total) : null].filter(Boolean).join(' · ');
  const cancel = <Button title={it.full || it.cannot ? 'Close' : 'Cancel'} variant="secondary" disabled={it.busy} onPress={close} style={{ height: 56, borderRadius: 18, paddingHorizontal: 22, ...(it.full || it.cannot ? { flex: 1 } : null) }} />;
  return (
    <BottomSheet
      visible
      width={480}
      onClose={close}
      title={<DialogHead mark={parent.label} tint={parent.order_id ? 'primaryTint' : 'fill'} title={`Split ${named(parent.label)}`} sub={facts} />}
      footer={
        it.full || it.cannot ? (
          <View style={{ flexDirection: 'row' }}>{cancel}</View>
        ) : (
          <View style={{ gap: 18 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 14, paddingHorizontal: 4 }}>
              <Txt size={14} weight={600} numberOfLines={1} style={{ flexShrink: 1 }}>
                {it.together}
              </Txt>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Glyph name="check" size={16} color="successText" stroke={2.6} />
                <Txt size={14} weight={600} color="successText" tabular>
                  {it.used} of {plural(parent.seats, 'seat')} used
                </Txt>
              </View>
            </View>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              {cancel}
              <Button title={it.title} disabled={!it.changed} loading={it.busy} onPress={it.split} style={{ flex: 1, height: 56, borderRadius: 18 }} />
            </View>
          </View>
        )
      }
    >
      {it.cannot ? (
        <Notice tone="warning" icon="account-group-outline" title="This table has one seat" text="There is nothing to split off." />
      ) : it.full ? (
        <Notice tone="warning" icon="account-group-outline" title="No free seats to split off" text={`The ${plural(it.party, 'guest')} at ${named(parent.label)} fill all ${plural(parent.seats, 'seat')}. Move them to a bigger table, or free a seat first.`} />
      ) : (
        <View style={{ gap: 18 }}>
          {it.asks ? <SeatRow name="How many guests are seated?" steps="guests" under={it.asks.guests === 1 ? 'guest' : 'guests'} value={it.asks.guests} min={1} max={it.asks.most} onChange={it.asks.tell} /> : null}
          {it.choices.length > 1 ? <Segments tall options={it.choices.map((n) => ({ value: n, label: `${n} tables` }))} value={it.count} onChange={it.choose} /> : null}
          <View style={{ gap: 10 }}>
            {it.rows.map((row) => (
              <SeatRow key={row.name} name={row.name} what={row.keeps ? 'Keeps the current order and bill' : row.what} steps={`seats at ${row.name}`} under={row.seats === 1 ? 'seat' : 'seats'} value={row.seats} min={row.min} max={row.max} onChange={row.change} />
            ))}
            {it.more ? (
              <Press onPress={it.more} accessibilityRole="button" style={({ pressed }) => [{ height: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderRadius: 20, borderWidth: 1, borderColor: t.c.primaryLine, backgroundColor: pressed ? t.c.primaryWash : 'transparent' }, t.outline]}>
                <Glyph name="plus" size={15} color="orangeInk" />
                <Txt size={14} weight={600} color="orangeInk">
                  Add a table
                </Txt>
              </Press>
            ) : null}
          </View>
        </View>
      )}
    </BottomSheet>
  );
}

// One of the new tables with its seats, on a grey row.
function SeatRow({ name, what, steps, ...count }) {
  const t = useTheme();
  return (
    <View style={[{ minHeight: 72, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8, paddingLeft: 18, paddingRight: 10, borderRadius: 20, backgroundColor: t.c.fill }, t.outline]}>
      <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
        <Txt size={what ? 17 : 15} weight={600} numberOfLines={2}>
          {name}
        </Txt>
        {what ? (
          <Txt size={13} weight={500} color="textSecondary" numberOfLines={2}>
            {what}
          </Txt>
        ) : null}
      </View>
      <Stepper wide name={steps} {...count} />
    </View>
  );
}
