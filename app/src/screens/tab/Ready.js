// The pass on a tablet (board TabReady): every order with finished dishes at the left, and beside it the
// serve tray: what has been ticked, to be marked served in one go. One tap serves a whole order.
import { Linking, View } from 'react-native';
import { usePlaceNames } from '../../lib/places';
import { useTheme } from '../../theme';
import { Press } from '../../theme/motion';
import { useTablet } from '../../lib/tablet';
import { LATE, readyGlyph, servings, useReadyQueue } from '../../lib/useReadyQueue';
import { orderLabel, plural } from '../../lib/format';
import { Screen } from '../../components/Screen';
import { AppHeader } from '../../components/AppHeader';
import { Txt } from '../../components/Txt';
import { Glyph } from '../../components/Glyph';
import { Chip } from '../../components/Chip';
import { Button } from '../../components/Button';
import { IconTile } from '../../components/Kit';
import { Box } from '../../components/Lists';
import { VegMark } from '../../components/VegMark';
import { Age } from '../../components/TimerChip';
import { Why } from '../../components/Feedback';
import { dishName, extrasOf } from '../../components/OrderLines';
import { CardColumns, Progress, SidePanel, TabColumns, TabHead } from '../../components/Tab';

export function TabReady() {
  const wide = useTablet() === 'wide';
  const queue = useReadyQueue();
  const { all, groups, total } = queue;
  return (
    <Screen fixed header={<AppHeader crumbs={[{ label: 'Tables', href: '/new-order/tables' }, { label: 'Ready' }]} />}>
      <TabHead
        title="Ready to serve"
        right={
          <Txt size={12} weight={500} color="textSecondary" tabular accessibilityLiveRegion="polite">
            {plural(all.length, 'order')} · {plural(total, 'dish', 'dishes')}
          </Txt>
        }
      />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 }}>
        {queue.filters.map((f) => (
          <Chip key={f.value} label={f.label} note={String(f.count)} selected={queue.filter === f.value} onPress={() => queue.setFilter(f.value)} />
        ))}
      </View>
      <TabColumns width={wide ? 360 : 298} panel={(width) => <Tray queue={queue} width={width} />}>
        {(columns) => (groups.length === 0 ? <CaughtUp none={all.length === 0} /> : <CardColumns items={groups} columns={columns} render={(group) => <ReadyCard group={group} queue={queue} />} />)}
      </TabColumns>
    </Screen>
  );
}

function CaughtUp({ none }) {
  const t = useTheme();
  return (
    <View style={[{ alignItems: 'center', gap: 8, paddingVertical: 48, paddingHorizontal: 20, borderRadius: 20, backgroundColor: t.c.card }, t.edge, t.outline]}>
      <View style={{ width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center', backgroundColor: t.c.successTint }}>
        <Glyph name="check" size={24} color="success" stroke={2.6} />
      </View>
      <Txt size={17} weight={600} align="center">
        {none ? 'All caught up' : 'None here'}
      </Txt>
      <Txt size={13} weight={500} color="textSecondary" align="center">
        {none ? 'Nothing is waiting to be served.' : 'Nothing ready matches this filter.'}
      </Txt>
    </View>
  );
}

// One order: its ready dishes with a tick each, and all of them at the foot.
function ReadyCard({ group, queue }) {
  const t = useTheme();
  const placeOf = usePlaceNames();
  const { order, items, since } = group;
  const count = items.filter((i) => queue.isPicked(i.id)).length;
  const allOn = count === items.length;
  const dineIn = order.type === 'dine_in';
  const car = order.car_number;
  const sub = dineIn
    ? [placeOf(order.area_id), order.guests ? plural(order.guests, 'guest') : null]
    : [car ? 'In-car' : null, order.type === 'delivery' ? order.delivery_address : null, car && order.customer_name ? order.customer_name : null];
  const phone = !dineIn && order.customer_phone ? order.customer_phone : null;
  return (
    <View
      style={[
        { padding: count ? 15 : 16, borderRadius: 20, backgroundColor: t.c.card },
        count ? { borderWidth: 2, borderColor: t.c.primary } : t.edge,
        t.name === 'light' ? { boxShadow: count ? '0px 6px 18px rgba(244, 102, 27, 0.12)' : '0px 4px 12px rgba(24, 24, 27, 0.04)' } : null,
        t.outline,
      ]}
    >
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12 }}>
        <IconTile glyph={readyGlyph(order)} glyphSize={20} color="success" tone="successTint" size={44} radius={12} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: 8 }}>
            <Txt size={16} weight={600} accessibilityRole="header" numberOfLines={1} style={{ flexShrink: 1 }}>
              {orderLabel(order)}
            </Txt>
            <Txt size={13} weight={600} color="textSecondary" tabular>
              #{order.number}
            </Txt>
          </View>
          {sub.some(Boolean) ? (
            <Txt size={13} weight={500} color="textSecondary" numberOfLines={1} style={{ marginTop: 2 }}>
              {sub.filter(Boolean).join(' · ')}
            </Txt>
          ) : null}
        </View>
        {phone ? (
          <Press
            onPress={() => Linking.openURL(`tel:${phone}`)}
            hitSlop={6}
            accessibilityRole="button"
            accessibilityLabel={`Call ${order.customer_name || 'the guest'}`}
            style={({ pressed }) => [{ width: 32, height: 32, marginVertical: -2, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: pressed ? t.c.fill : t.c.card }, t.edge, t.outline]}
          >
            <Glyph name="phone" size={15} color="text" />
          </Press>
        ) : null}
        <Age since={since} now={queue.now} warnAt={LATE} />
      </View>

      <View style={[{ marginTop: 12, paddingHorizontal: 14, borderRadius: 16, borderWidth: 1, borderColor: t.c.insetLine, backgroundColor: t.c.inset, overflow: 'hidden' }, t.outline]}>
        {items.map((item, i) => (
          <Dish key={item.id} item={item} first={i === 0} on={queue.isPicked(item.id)} onPress={() => queue.toggle(item.id)} />
        ))}
      </View>

      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginTop: 14 }}>
        <Press
          onPress={() => queue.setGroup(items, !allOn)}
          accessibilityRole="button"
          accessibilityLabel={`${allOn ? 'Clear the selection' : 'Select all'} of ${orderLabel(order)}`}
          style={{ minHeight: 40, justifyContent: 'center', paddingRight: 8 }}
        >
          <Txt size={13} weight={600} color="orangeInk">
            {allOn ? 'Clear selection' : 'Select all'}
          </Txt>
        </Press>
        <Press
          onPress={() => queue.serveOrder(group)}
          disabled={!queue.online || !!queue.busy}
          hitSlop={{ top: 2, bottom: 2 }}
          accessibilityRole="button"
          accessibilityLabel={`Serve all ${plural(servings(items), 'dish', 'dishes')} of ${orderLabel(order)}`}
          accessibilityState={{ disabled: !queue.online || !!queue.busy, busy: queue.busy === group.id }}
          style={({ pressed }) => [
            { minHeight: 40, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, borderRadius: 12, backgroundColor: pressed ? t.c.fill : t.c.card, opacity: !queue.online || queue.busy === group.id ? 0.5 : 1 },
            t.edge,
            t.outline,
          ]}
        >
          <Glyph name="check" size={15} color="success" stroke={2.4} />
          <Txt size={13} weight={600} tabular>
            Serve all{'  '}
            {servings(items)}
          </Txt>
        </Press>
      </View>
    </View>
  );
}

function Dish({ item, first, on, onPress }) {
  const t = useTheme();
  const extras = extrasOf(item);
  return (
    <Press
      onPress={onPress}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: on }}
      aria-checked={on}
      accessibilityLabel={`${item.qty} ${dishName(item)}${extras ? `, ${extras}` : ''}${item.allergy_note ? `, allergy: ${item.allergy_note}` : ''}`}
      style={({ pressed }) => ({ minHeight: 48, flexDirection: 'row', gap: 12, paddingVertical: 12, borderTopWidth: first ? 0 : 1, borderTopColor: t.c.line, opacity: pressed ? 0.7 : 1 })}
    >
      <Box checked={on} big />
      <Txt size={14} weight={600} color="textSecondary" tabular style={{ minWidth: 26 }}>
        {item.qty}×
      </Txt>
      <VegMark veg={item.veg} style={{ marginTop: 2 }} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Txt size={15} weight={600}>
          {dishName(item)}
        </Txt>
        {extras ? (
          <Txt size={12} weight={500} color="textSecondary" style={{ marginTop: 2 }}>
            {extras}
          </Txt>
        ) : null}
        {item.allergy_note ? (
          <View style={{ flexDirection: 'row', gap: 4, marginTop: 3 }}>
            <Glyph name="alert" size={13} color="errorText" stroke={2.2} style={{ marginTop: 1 }} />
            <Txt size={12} weight={600} color="errorText" style={{ flex: 1 }}>
              Allergy: {item.allergy_note}
            </Txt>
          </View>
        ) : null}
      </View>
    </Press>
  );
}

// What is on the tray, by order, and the one button that says it has all reached the tables.
function Tray({ queue, width }) {
  const t = useTheme();
  const { picked, pickedCount, total } = queue;
  return (
    <SidePanel
      width={width}
      pad={14}
      style={{ borderRadius: 24 }}
      headStyle={{ flexDirection: 'column', alignItems: 'stretch', gap: 14, paddingTop: 18, paddingBottom: 16, paddingLeft: 18, paddingRight: 18 }}
      head={
        <>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <IconTile glyph="cloche" glyphSize={22} color="primary" tone="primaryTint" size={42} radius={13} />
            <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Txt size={16} weight={600} accessibilityRole="header">
                  Serve tray
                </Txt>
                <View style={{ minWidth: 22, height: 22, paddingHorizontal: 7, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: pickedCount ? t.c.primary : t.c.track }}>
                  <Txt size={12} weight={600} color={pickedCount ? 'onPrimary' : 'textSecondary'} tabular allowFontScaling={false}>
                    {pickedCount}
                  </Txt>
                </View>
              </View>
              <Txt size={12} weight={500} color="textSecondary" tabular accessibilityLiveRegion="polite">
                {pickedCount} of {plural(total, 'dish', 'dishes')} picked up
              </Txt>
            </View>
            {pickedCount ? (
              <Press onPress={queue.clear} hitSlop={5} accessibilityRole="button" accessibilityLabel="Clear the tray" style={({ pressed }) => [{ minHeight: 34, justifyContent: 'center', paddingHorizontal: 12, borderRadius: 10, backgroundColor: pressed ? t.c.fill2 : t.c.fill }, t.outline]}>
                <Txt size={13} weight={600} color="textMid">
                  Clear
                </Txt>
              </Press>
            ) : null}
          </View>
          <Progress part={total ? pickedCount / total : 0} label="Dishes picked up" />
        </>
      }
      foot={
        <View style={{ gap: 12 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 4 }}>
            <View style={{ width: 20, height: 20, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: t.c.successTint }}>
              <Glyph name="check" size={12} color="success" stroke={2.8} />
            </View>
            <Txt size={13} weight={500} color="textSecondary" style={{ flex: 1 }}>
              Served · last 30 min
            </Txt>
            <Txt size={14} weight={600} tabular>
              {queue.servedLately}
            </Txt>
          </View>
          {!queue.online ? <Why>Not connected. Buttons work again as soon as the connection is back.</Why> : null}
          <Button
            title={pickedCount ? `Mark ${pickedCount} served` : 'Mark served'}
            label={pickedCount ? `Mark ${plural(pickedCount, 'dish', 'dishes')} served` : 'Mark served'}
            icon="check"
            loading={queue.busy === 'picked'}
            disabled={!pickedCount || !queue.online || !!queue.busy}
            onPress={queue.servePicked}
            style={{ borderRadius: 18 }}
          />
        </View>
      }
    >
      {picked.length === 0 ? (
        <View style={{ minHeight: 220, alignItems: 'center', justifyContent: 'center', gap: 10, padding: 20 }}>
          <View style={{ width: 64, height: 64, borderRadius: 32, borderWidth: 1.5, borderStyle: 'dashed', borderColor: t.c.dashed, alignItems: 'center', justifyContent: 'center' }}>
            <Glyph name="cloche" size={26} color="quiet" />
          </View>
          <Txt size={15} weight={600} align="center">
            Tray is empty
          </Txt>
          <Txt size={13} weight={500} color="textSecondary" align="center">
            Tick dishes as you pick them up
          </Txt>
        </View>
      ) : (
        <View style={{ gap: 12 }}>
          {picked.map(({ id, order, items, of }) => (
            <View key={id} style={[{ paddingTop: 12, paddingBottom: 6, paddingHorizontal: 12, borderRadius: 18, borderWidth: 1, borderColor: t.c.insetLine, backgroundColor: t.c.inset }, t.outline]}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 2, paddingBottom: 8 }}>
                <View style={[{ width: 28, height: 28, borderRadius: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: t.c.card }, t.edge]}>
                  <Glyph name={readyGlyph(order)} size={14} color="textMid" />
                </View>
                <Txt size={13} weight={600} numberOfLines={1} style={{ flex: 1 }}>
                  {orderLabel(order)}
                </Txt>
                <Txt size={12} weight={500} color="textSecondary" tabular>
                  {servings(items)} of {servings(of)}
                </Txt>
              </View>
              {items.map((item, i) => (
                <View key={item.id} style={{ minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 2, borderTopWidth: i ? 1 : 0, borderTopColor: t.c.line }}>
                  <VegMark veg={item.veg} size={14} />
                  <Txt size={14} weight={600} numberOfLines={2} style={{ flex: 1 }}>
                    {dishName(item)}
                  </Txt>
                  <View style={[{ minHeight: 26, justifyContent: 'center', paddingHorizontal: 8, borderRadius: 8, backgroundColor: t.c.card }, t.edge]}>
                    <Txt size={12} weight={600} color="textMid" tabular>
                      ×{item.qty}
                    </Txt>
                  </View>
                  <Press onPress={() => queue.toggle(item.id)} hitSlop={7} accessibilityRole="button" accessibilityLabel={`Take ${dishName(item)} off the tray`} style={({ pressed }) => ({ width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: pressed ? t.c.fill : 'transparent' })}>
                    <Glyph name="close" size={13} color="textSecondary" stroke={2} />
                  </Press>
                </View>
              ))}
            </View>
          ))}
        </View>
      )}
    </SidePanel>
  );
}
