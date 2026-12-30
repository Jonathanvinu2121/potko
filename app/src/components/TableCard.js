import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Animated, Platform, Pressable, View } from 'react-native';
import { useTheme } from '../theme';
import { minutesSince } from '../lib/useNow';
import { TABLE_STATUS } from '../lib/orders';
import { unitPieces, unitSeats, unitLabel } from '../lib/units';
import { money, elapsed, plural } from '../lib/format';
import { Txt, H, Small } from './Txt';
import { Icon } from './Icon';
import { WORD } from './Rows';
import { Group } from './Card';
import { TableArt, TablePiece, TablePieces, CutLine } from './TableGraphic';
import { isStill } from '../theme/motion';

// What stands under a table: "3 min · ₹483" for one with an order, "2 guests" while it is only
// seated, "4 seats" for a free one.
function factsOf(table, now, showAmount, seats = table.seats) {
  if (table.status === 'free') return plural(seats, 'seat');
  const facts = [];
  if (table.order_created_at) facts.push(elapsed(minutesSince(table.order_created_at, now)));
  else if (table.order_guests) facts.push(plural(table.order_guests, 'guest'));
  else facts.push(plural(seats, 'seat'));
  if (showAmount && table.order_total > 0) facts.push(money(table.order_total));
  return facts.join(' · ');
}

const takerOf = (table) => table.order_waiter_name ?? table.locked_by_name ?? 'Taken';

// The words under a table: who has it, or what is happening there and for how long.
function Caption({ table, taken, now, showAmount, seats, center = true }) {
  const status = TABLE_STATUS[table.status] ?? TABLE_STATUS.free;
  const free = table.status === 'free';
  if (taken) {
    return (
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: center ? 'center' : 'flex-start', gap: 4 }}>
        <Icon name="lock-outline" size={16} color="textSecondary" />
        <Txt size={13} weight={600} color="textSecondary" numberOfLines={1} style={{ flexShrink: 1 }}>
          {takerOf(table)}
        </Txt>
      </View>
    );
  }
  return (
    <View>
      {free ? null : (
        <Txt size={13} weight={600} color={WORD[status.tone]} center={center} numberOfLines={2}>
          {status.short}
        </Txt>
      )}
      <Small center={center} tabular numberOfLines={2}>
        {factsOf(table, now, showAmount, seats)}
      </Small>
    </View>
  );
}

// Shakes once when shakeKey changes (a tap on a table someone else has); not with less motion.
function Shake({ shakeKey, style, children }) {
  const at = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!shakeKey || isStill()) return;
    const step = (toValue) => Animated.timing(at, { toValue, duration: 50, useNativeDriver: Platform.OS !== 'web' });
    Animated.sequence([step(6), step(-6), step(4), step(-4), step(0)]).start();
  }, [shakeKey, at]);
  return <Animated.View style={[style, { transform: [{ translateX: at }] }]}>{children}</Animated.View>;
}

const saidOf = (table, name, seats, { taken, mine, selected }) => {
  const status = TABLE_STATUS[table.status] ?? TABLE_STATUS.free;
  if (taken) return `${name}, taken by ${takerOf(table)}`;
  return `${name}, ${plural(seats, 'seat')}, ${table.status === 'free' ? 'free' : status.short}${mine ? ', mine' : ''}${selected ? ', selected' : ''}`;
};

// One whole table on a grid of tables: a drawing of the table with its chairs, coloured by what is
// happening there, and the state written out under it.
//   width       of the cell it stands in
//   mine        this waiter holds the table
//   taken       another waiter holds it: dimmed, a lock and their name (waiter screens only)
//   showAmount  the bill so far (manager screens)
//   selected    picked (a table to move to): black
//   shakeKey    change this number to make the table shake once (tap on a taken table)
export function TableCard({ table, width = 112, mine, taken, busy, now, shakeKey, showAmount, selected, onPress, onLongPress }) {
  const t = useTheme();
  const art = Math.min(100 * (t.d.columns === 2 ? 1.3 : 1), width - 4, 132);
  return (
    <Shake shakeKey={shakeKey}>
      <Pressable
        onPress={onPress}
        onLongPress={onLongPress}
        delayLongPress={350}
        disabled={busy}
        accessibilityRole="button"
        accessibilityLabel={saidOf(table, table.label, table.seats, { taken, mine, selected })}
        accessibilityHint={onLongPress ? 'Hold for more options' : undefined}
        aria-pressed={selected === undefined ? undefined : !!selected}
        style={({ pressed }) => ({ alignItems: 'center', gap: 6, minHeight: 100, paddingVertical: 4, borderRadius: t.radius.tile, transform: [{ scale: pressed ? 0.96 : 1 }], opacity: pressed ? 0.8 : 1 })}
      >
        <View>
          <TableArt label={table.label} seats={table.seats} shape={table.shape} status={taken ? 'taken' : selected ? 'chosen' : table.status} guests={selected ? undefined : table.order_guests || undefined} width={art} dim={taken} />
          {busy ? (
            <View style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, alignItems: 'center', justifyContent: 'center' }}>
              <View style={[{ width: 40, height: 40, borderRadius: 20, backgroundColor: t.c.card, alignItems: 'center', justifyContent: 'center' }, t.float]}>
                <ActivityIndicator size="small" color={t.c.primary} />
              </View>
            </View>
          ) : null}
        </View>
        <View style={{ alignSelf: 'stretch' }}>
          <Caption table={table} taken={taken} now={now} showAmount={showAmount} />
        </View>
      </Pressable>
    </Shake>
  );
}

// A table that is split into parts, or tables joined for one party, shown across the full width.
// Each part of a split table is tapped and held like a table; joined tables are one.
//   isMine(table), isTaken(table)   how each part stands for the person looking (waiter screens)
//   onPressTable(table)             a part, or the lead of joined tables, was tapped
//   onLongPressTable(table)         ... or held
//   onChange                        "Change split" (split tables, when given)
export function TableGroupCard({ unit, now, showAmount, isMine = () => false, isTaken = () => false, busyId, shakes = {}, onPressTable, onLongPressTable, onChange }) {
  const t = useTheme();
  const [width, setWidth] = useState(0);
  const split = unit.kind === 'split';
  const title = split ? `${unit.table.label} · split in ${unit.parts.length}` : `${unitLabel(unit)} · joined`;
  // Parts stand side by side, as many as have room for their words, the rest in a second row.
  const perRow = Math.max(2, Math.min(4, Math.floor(width / 96) || 2));
  const rows = [];
  if (split) for (let i = 0; i < unit.parts.length; i += perRow) rows.push(unit.parts.slice(i, i + perRow));

  const touch = (table, name, seats) => ({
    onPress: () => onPressTable?.(table),
    onLongPress: onLongPressTable ? () => onLongPressTable(table) : undefined,
    delayLongPress: 350,
    disabled: busyId === table.id || !onPressTable,
    accessibilityRole: 'button',
    accessibilityLabel: saidOf(table, name, seats, { taken: isTaken(table), mine: isMine(table) }),
    accessibilityHint: onLongPressTable ? 'Hold for more options' : undefined,
  });

  return (
    <Group style={{ borderRadius: t.radius.big, paddingTop: 8, paddingBottom: 14 }}>
      <View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44, paddingLeft: 16, paddingRight: split && onChange ? 4 : 16 }}>
          <Icon name={split ? 'call-split' : 'call-merge'} size={20} color="textSecondary" />
          <H numberOfLines={1} style={{ flex: 1 }}>
            {title}
          </H>
          {split && onChange ? (
            <Pressable onPress={onChange} accessibilityRole="button" accessibilityLabel={`Change how ${unit.table.label} is split`} style={({ pressed }) => ({ minHeight: 44, justifyContent: 'center', paddingHorizontal: 12, opacity: pressed ? 0.6 : 1 })}>
              <Txt weight={600} color="textSecondary">
                Change split
              </Txt>
            </Pressable>
          ) : (
            <Small tabular>{plural(unitSeats(unit), 'seat')}</Small>
          )}
        </View>

        <View onLayout={(e) => setWidth(Math.floor(e.nativeEvent.layout.width))} style={{ marginHorizontal: 16, marginTop: 4, gap: 12, alignItems: 'center' }}>
          {split
            ? rows.map((parts, r) => (
                <View key={r} style={{ flexDirection: 'row', width: '100%', maxWidth: parts.length * 160, gap: 6 }}>
                  {parts.map((part, i) => {
                    const taken = isTaken(part);
                    return (
                      <View key={part.id} style={{ flex: 1, flexDirection: 'row', gap: 6 }}>
                        {i > 0 ? <View style={{ height: 88, flexDirection: 'row' }}><CutLine /></View> : null}
                        <Shake shakeKey={shakes[part.id]} style={{ flex: 1 }}>
                          <Pressable {...touch(part, part.label, part.seats)} style={({ pressed }) => ({ gap: 6, opacity: pressed ? 0.7 : taken ? 0.6 : 1 })}>
                            <TablePiece label={part.label} seats={part.seats} status={taken ? 'taken' : part.status} guests={part.order_guests || undefined} first={i === 0} last={i === parts.length - 1} room={width ? width / parts.length - 12 : 90} />
                            {busyId === part.id ? <ActivityIndicator size="small" color={t.c.primary} /> : <Caption table={part} taken={taken} now={now} showAmount={showAmount} />}
                          </Pressable>
                        </Shake>
                      </View>
                    );
                  })}
                </View>
              ))
            : (
                <Shake shakeKey={shakes[unit.table.id]}>
                  <Pressable {...touch(unit.table, unitLabel(unit), unitSeats(unit))} style={({ pressed }) => ({ alignItems: 'center', gap: 6, opacity: pressed ? 0.7 : isTaken(unit.table) ? 0.6 : 1 })}>
                    {width ? <TablePieces pieces={unitPieces(unit).map((p) => (isTaken(unit.table) ? { ...p, status: 'taken' } : p))} linked width={Math.min(width, Math.max(220, unit.members.length * 130))} big /> : null}
                    {busyId === unit.table.id ? <ActivityIndicator size="small" color={t.c.primary} /> : <Caption table={unit.table} taken={isTaken(unit.table)} now={now} showAmount={showAmount} seats={unitSeats(unit)} />}
                  </Pressable>
                </Shake>
              )}
        </View>
      </View>
    </Group>
  );
}
