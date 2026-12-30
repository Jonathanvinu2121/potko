import { Linking, Pressable, ScrollView, View } from 'react-native';
import { useTheme } from '../../src/theme';
import { usePlaceNames } from '../../src/lib/places';
import { useTablet } from '../../src/lib/tablet';
import { LATE, readyGlyph, servings, useReadyQueue } from '../../src/lib/useReadyQueue';
import { orderLabel, plural } from '../../src/lib/format';
import { TabReady } from '../../src/screens/tab/Ready';
import { Screen } from '../../src/components/Screen';
import { AppHeader } from '../../src/components/AppHeader';
import { Txt } from '../../src/components/Txt';
import { Glyph } from '../../src/components/Glyph';
import { Chip } from '../../src/components/Chip';
import { Button } from '../../src/components/Button';
import { IconTile } from '../../src/components/Kit';
import { Age } from '../../src/components/TimerChip';
import { VegMark } from '../../src/components/VegMark';
import { EmptyState } from '../../src/components/EmptyState';
import { Why } from '../../src/components/Feedback';
import { dishName, extrasOf } from '../../src/components/OrderLines';

// A round tick, 26 across: orange with a white check when chosen, an empty grey ring when not.
function Tick({ on }) {
  const t = useTheme();
  return (
    <View
      style={[
        { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
        on ? { backgroundColor: t.c.primary } : { borderWidth: 2, borderColor: t.c.quiet, backgroundColor: t.c.card },
      ]}
    >
      {on ? <Glyph name="check" size={14} color="onPrimary" stroke={3} /> : null}
    </View>
  );
}

// Every dish the kitchen has finished, by order, oldest first. Tick dishes, or "Select all" on an
// order, and Mark served delivers them all at once. On a tablet the ticked ones stand on a tray beside
// the list.
export default function Ready() {
  return useTablet() ? <TabReady /> : <PhoneReady />;
}

function PhoneReady() {
  const t = useTheme();
  const { now, online, busy, all, groups, filters, filter, setFilter, total, pickedCount, isPicked: on, toggle, setGroup, clear, servePicked } = useReadyQueue();

  const placeOf = usePlaceNames();
  const card = ({ order, items, since }) => {
    const allOn = items.every((i) => on(i.id));
    const someOn = items.some((i) => on(i.id));
    const dineIn = order.type === 'dine_in';
    const car = order.car_number;
    const sub = dineIn
      ? [placeOf(order.area_id), order.guests ? plural(order.guests, 'guest') : null]
      : [car ? 'In-car' : null, order.type === 'delivery' ? order.delivery_address : null, car && order.customer_name ? order.customer_name : null];
    const phone = !dineIn && order.customer_phone ? order.customer_phone : null;
    return (
      <View
        key={order.id}
        style={[
          { borderRadius: 20, backgroundColor: t.c.card, overflow: 'hidden' },
          someOn ? { borderWidth: 2, borderColor: t.c.primary } : t.edge,
          t.name === 'light' ? { boxShadow: '0px 6px 18px rgba(24, 24, 27, 0.06)' } : null,
          t.outline,
        ]}
      >
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12, padding: someOn ? 15 : 16 }}>
          <IconTile glyph={readyGlyph(order)} size={44} radius={12} glyphSize={22} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: 8 }}>
              <Txt size={16} weight={600} accessibilityRole="header" style={{ flexShrink: 1 }}>
                {orderLabel(order)}
              </Txt>
              <Txt size={13} weight={600} color="textSecondary" tabular>
                Order #{order.number}
              </Txt>
            </View>
            {sub.some(Boolean) ? (
              <Txt size={13} weight={500} color="textSecondary" numberOfLines={1} style={{ marginTop: 2 }}>
                {sub.filter(Boolean).join(' · ')}
              </Txt>
            ) : null}
          </View>
          {phone ? (
            <Pressable
              onPress={() => Linking.openURL(`tel:${phone}`)}
              hitSlop={4}
              accessibilityRole="button"
              accessibilityLabel={`Call ${order.customer_name || 'the guest'}`}
              style={({ pressed }) => [{ width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: pressed ? t.c.fill : t.c.card }, t.edge, t.outline]}
            >
              <Glyph name="phone" size={16} color="text" />
            </Pressable>
          ) : null}
          <Age since={since} now={now} warnAt={LATE} />
        </View>

        <Pressable
          onPress={() => setGroup(items, !allOn)}
          accessibilityRole="checkbox"
          accessibilityState={{ checked: allOn ? true : someOn ? 'mixed' : false }}
          aria-checked={allOn ? true : someOn ? 'mixed' : false}
          accessibilityLabel={`Select all ${plural(servings(items), 'dish', 'dishes')} of ${orderLabel(order)}`}
          style={({ pressed }) => ({
            flexDirection: 'row',
            alignItems: 'center',
            gap: 10,
            minHeight: 44,
            paddingHorizontal: someOn ? 15 : 16,
            backgroundColor: pressed ? t.c.fill : t.c.background,
            borderTopWidth: 1,
            borderBottomWidth: 1,
            borderColor: t.c.line,
          })}
        >
          <Txt size={12} weight={500} color="textSecondary" style={{ flex: 1 }}>
            {plural(servings(items), 'dish', 'dishes')} ready
          </Txt>
          <Txt size={13} weight={600} color={allOn ? 'link' : 'text'}>
            {allOn ? 'All selected' : 'Select all'}
          </Txt>
          <Tick on={allOn} />
        </Pressable>

        {items.map((item, i) => {
          const mine = on(item.id);
          const extras = extrasOf(item);
          return (
            <Pressable
              key={item.id}
              onPress={() => toggle(item.id)}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: mine }}
              aria-checked={mine}
              accessibilityLabel={`${item.qty} ${dishName(item)}${extras ? `, ${extras}` : ''}${item.allergy_note ? `, allergy: ${item.allergy_note}` : ''}`}
              style={({ pressed }) => ({
                flexDirection: 'row',
                alignItems: 'center',
                gap: 10,
                minHeight: 56,
                paddingVertical: 10,
                paddingHorizontal: someOn ? 15 : 16,
                backgroundColor: pressed ? t.c.fill : mine ? t.c.successWash : t.c.card,
                borderTopWidth: i > 0 ? 1 : 0,
                borderColor: t.c.line,
              })}
            >
              <Txt size={14} weight={600} color="textSecondary" tabular style={{ minWidth: 26 }}>
                {item.qty}×
              </Txt>
              <VegMark veg={item.veg} size={14} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Txt size={14} weight={600}>
                  {dishName(item)}
                </Txt>
                {extras ? (
                  <Txt size={12} weight={500} color="textSecondary">
                    {extras}
                  </Txt>
                ) : null}
                {item.allergy_note ? (
                  <View style={{ flexDirection: 'row', gap: 4 }}>
                    <Glyph name="alert" size={12} color="errorText" stroke={2.4} style={{ marginTop: 2 }} />
                    <Txt size={12} weight={600} color="errorText" style={{ flex: 1 }}>
                      Allergy: {item.allergy_note}
                    </Txt>
                  </View>
                ) : null}
              </View>
              <Tick on={mine} />
            </Pressable>
          );
        })}
      </View>
    );
  };

  return (
    <Screen
      header={<AppHeader crumb="Ready" />}
      floating
      gap={12}
      footer={
        pickedCount === 0 ? null : (
          <View>
            {!online ? <Why>Not connected. Buttons work again as soon as the connection is back.</Why> : null}
            <View style={[{ flexDirection: 'row', gap: 8, padding: 8, borderRadius: 20, backgroundColor: t.c.card }, t.edge, t.name === 'light' ? { boxShadow: '0px 12px 28px rgba(24, 24, 27, 0.16)' } : null, t.outline]}>
              <Button title="Cancel" variant="secondary" small disabled={!!busy} onPress={clear} style={{ paddingHorizontal: 20 }} />
              <Button title="Mark served" label={`Mark ${plural(pickedCount, 'dish', 'dishes')} served`} icon="check" small loading={!!busy} disabled={!online} onPress={servePicked} style={{ flex: 1 }} />
            </View>
          </View>
        )
      }
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Txt size={24} weight={600} accessibilityRole="header" style={{ flex: 1 }}>
          Ready to serve
        </Txt>
        {all.length > 0 ? (
          <Txt size={12} weight={500} color="textSecondary" tabular accessibilityLiveRegion="polite">
            {plural(total, 'dish', 'dishes')} · {plural(all.length, 'order')}
          </Txt>
        ) : null}
      </View>

      {all.length === 0 ? (
        <EmptyState art="dome" title="Nothing ready yet" text="Ready kitchen items will appear here as soon as they are prepared." />
      ) : (
        <>
          <ScrollView keyboardShouldPersistTaps="handled" horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -t.space.screen, flexGrow: 0 }} contentContainerStyle={{ gap: 8, paddingHorizontal: t.space.screen }}>
            {filters.map((f) => (
              <Chip
                key={f.value}
                label={f.label}
                note={String(f.count)}
                left={f.value === 'late' ? <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: t.c.orangeInk }} /> : null}
                selected={filter === f.value}
                onPress={() => setFilter(f.value)}
              />
            ))}
          </ScrollView>
          {groups.length === 0 ? (
            <EmptyState art="dome" title="None here" text="Nothing ready matches this filter." />
          ) : (
            <View style={{ gap: 12, marginTop: 2 }}>{groups.map(card)}</View>
          )}
        </>
      )}
    </Screen>
  );
}
