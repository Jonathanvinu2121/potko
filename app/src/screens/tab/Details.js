// Who an order without a table is for, on a tablet: the form and beside it the people (or cars) who
// ordered lately, so a regular is one tap. Its button is in the bar at the foot of the page, above the
// keyboard while someone types.
import { View } from 'react-native';
import { useTheme, Surface } from '../../theme';
import { Press } from '../../theme/motion';
import { AWAY, useDetails } from '../../lib/useDetails';
import { useTablet } from '../../lib/tablet';
import { Screen } from '../../components/Screen';
import { AppHeader } from '../../components/AppHeader';
import { Txt } from '../../components/Txt';
import { Glyph } from '../../components/Glyph';
import { IconTile } from '../../components/Kit';
import { Avatar } from '../../components/Picture';
import { Skeleton } from '../../components/Skeleton';
import { TextField } from '../../components/TextField';
import { MoveFoot } from '../../components/MoveFoot';
import { TabHead } from '../../components/Tab';

export function TabDetails() {
  const t = useTheme();
  const wide = useTablet() === 'wide';
  const form = useDetails();
  const { kind, values } = form;
  const way = AWAY.find((w) => w.key === kind);
  const [first, second, ...rest] = form.asked;
  const card = [{ borderRadius: 22, backgroundColor: t.c.card }, t.edge, t.outline];

  // The foot says who it is for as it is typed, or what is still missing.
  const name = values.name.trim();
  const car = values.car.trim().toUpperCase();
  const who = !form.valid ? way.title : kind === 'car' ? `In-car · ${car || name}` : `${way.title} for ${name}`;
  const more = !form.valid
    ? kind === 'car'
      ? 'Enter the car number or a name'
      : 'Enter the customer’s name'
    : kind === 'car'
      ? car
        ? name || 'No name given'
        : 'No car number given'
      : [values.phone.trim() || 'No phone number', kind === 'delivery' ? values.address.trim() || 'no address yet' : null].filter(Boolean).join(' · ');

  return (
    <Screen
      header={<AppHeader crumbs={[{ label: 'New order', href: '/new-order' }, { label: way.title }]} />}
      footer={<MoveFoot what={who} sum={more} title="Continue to Menu" disabled={!form.valid} onPress={form.next} />}
    >
      <TabHead title={form.title} sub={form.hint} />
      <View style={{ flexDirection: wide ? 'row' : 'column', alignItems: wide ? 'flex-start' : 'stretch', gap: 16, marginTop: 14 }}>
        <View style={[card, { padding: 20, gap: 18, ...(wide ? { flex: 1 } : null) }]}>
          <Surface.Provider value="card">
            <View style={{ flexDirection: 'row', gap: 14 }}>
              <TextField {...form.field(first)} style={{ flex: 1, minWidth: 0 }} />
              <TextField {...form.field(second)} style={{ flex: 1, minWidth: 0 }} />
            </View>
            {rest.map((key) => (
              <TextField key={key} {...form.field(key)} />
            ))}
          </Surface.Provider>
        </View>
        <View style={[card, { overflow: 'hidden', ...(wide ? { width: 380 } : null) }]}>
          <Surface.Provider value="card">
            <Recent form={form} wide={wide} glyph={way.glyph} />
          </Surface.Provider>
        </View>
      </View>
    </Screen>
  );
}

function Recent({ form, wide, glyph }) {
  const t = useTheme();
  const cars = form.kind === 'car';
  const { recent } = form;
  const title = cars ? 'Recent cars' : 'Recent customers';
  const row = (c, i) => {
    const on = form.isIn(c);
    const name = (cars && c.car_number) || c.customer_name;
    const more = cars ? (c.car_number ? c.customer_name || 'No name given' : 'No car number') : [c.customer_phone, form.kind === 'delivery' ? c.delivery_address : null].filter(Boolean).join(' · ') || 'No phone number';
    return (
      <Press
        key={i}
        scale={0.99}
        onPress={() => form.fill(c)}
        accessibilityRole="button"
        accessibilityLabel={`${name}, ${more}`}
        accessibilityState={{ selected: on }}
        aria-pressed={on}
        style={({ pressed }) => ({
          ...(wide ? null : { width: '50%' }),
          minHeight: 64,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 12,
          paddingVertical: 8,
          paddingHorizontal: 20,
          borderTopWidth: 1,
          borderTopColor: t.c.rule,
          backgroundColor: on ? t.c.primaryWash : pressed ? t.c.fill : 'transparent',
        })}
      >
        {cars ? <IconTile glyph="car" glyphSize={20} size={40} radius={12} color="textSecondary" tone="fill" /> : <Avatar name={c.customer_name} size={40} />}
        <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
          <Txt size={15} weight={600} numberOfLines={1}>
            {name}
          </Txt>
          <Txt size={13} weight={500} color="textSecondary" numberOfLines={1}>
            {more}
          </Txt>
        </View>
        {on ? <Glyph name="check" size={18} color="link" stroke={2.4} /> : null}
      </Press>
    );
  };
  return (
    <>
      <View style={{ minHeight: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingHorizontal: 20 }}>
        <Txt size={15} weight={600} accessibilityRole="header">
          {title}
        </Txt>
        {recent?.length ? (
          <Txt size={13} weight={500} color="textSecondary">
            Tap to fill in
          </Txt>
        ) : null}
      </View>
      {!recent ? (
        <View style={{ gap: 10, paddingHorizontal: 20, paddingBottom: 20 }}>
          <Skeleton height={44} radius={12} />
          <Skeleton height={44} radius={12} />
        </View>
      ) : recent.length ? (
        <View style={wide ? null : { flexDirection: 'row', flexWrap: 'wrap' }}>{recent.map(row)}</View>
      ) : (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 20, paddingBottom: 20 }}>
          <IconTile glyph={glyph} glyphSize={20} size={40} radius={12} color="textSecondary" tone="fill" />
          <Txt size={13} weight={500} color="textSecondary" style={{ flex: 1 }}>
            {cars ? 'Nobody has ordered from a car yet. The next one will be listed here.' : 'Nobody yet. Whoever orders next will be listed here, so you type them only once.'}
          </Txt>
        </View>
      )}
    </>
  );
}
