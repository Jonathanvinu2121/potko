// Tables & floors on a desktop (board A5): the restaurant's dining areas, each a card that opens its
// layout; dragged into order, switched on and off, added at the top or at the end. What each button
// does, and its dialogs, come from the page itself (app/(manager)/more/tables/index.js).
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { useTheme } from '../../theme';
import { Press } from '../../theme/motion';
import { plural } from '../../lib/format';
import { areaKind } from '../../lib/floor';
import { Screen } from '../../components/Screen';
import { AppHeader } from '../../components/AppHeader';
import { Txt } from '../../components/Txt';
import { Glyph } from '../../components/Glyph';
import { SearchField } from '../../components/Lists';
import { DragList } from '../../components/DragList';
import { ListState } from '../../components/Feedback';
import { Picture } from '../../components/Picture';
import { Toggle } from '../../components/Bits';
import { DeskButton, DropMenu, NoMatch, PeachTile, Pill } from '../../components/Desk';

export const AREA_GLYPH = { indoor: 'home', private: 'crown', outdoor: 'sun', bar: 'glass', custom: 'tables' };

// The columns of a setup list: the handle, then what it is, its facts, its switch and its buttons.
const COLS = { handle: { width: 34 }, name: { flex: 1.6 }, kind: { flex: 1 }, count: { flex: 0.9 }, state: { flex: 1 }, end: { width: 92 } };
const Head = ({ style, children }) => (
  <Txt size={12} weight={600} color="textSecondary" allowFontScaling={false} style={[style, { textTransform: 'uppercase' }]}>
    {children}
  </Txt>
);

export function AddRow({ title, onPress, height = 64 }) {
  const t = useTheme();
  return (
    <Press onPress={onPress} scale={0.995} accessibilityRole="button" accessibilityLabel={title} style={({ hovered }) => ({ minHeight: height, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderRadius: 18, borderWidth: 2, borderStyle: 'dashed', borderColor: hovered ? t.c.chair : t.c.cardLine, backgroundColor: hovered ? t.c.card : 'transparent' })}>
      <Glyph name="plus" size={17} color="textSecondary" />
      <Txt size={15} weight={600} color="textSecondary">
        {title}
      </Txt>
    </Press>
  );
}

function AreaCard({ area, handle, onOpen, onSwitch, busy, menu }) {
  const t = useTheme();
  const kind = areaKind(area.kind);
  const glyph = AREA_GLYPH[area.kind] ?? 'home';
  const quiet = area.active ? 'textMid' : 'textSecondary';
  return (
    <View dataSet={{ lift: '' }} style={[{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingLeft: 8, paddingRight: 18, borderRadius: t.radius.card, borderWidth: 1, borderColor: t.c.cardLine, backgroundColor: t.c.card }, t.lift, t.outline]}>
      <View style={COLS.handle}>{handle}</View>
      <Press onPress={onOpen} scale={0.995} accessibilityRole="button" accessibilityLabel={`Open ${area.name}, ${plural(area.table_count, 'table')}, ${kind.label}${area.active ? '' : ', switched off'}`} style={{ flex: COLS.name.flex + COLS.kind.flex + COLS.count.flex, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 16 }}>
        <View style={[COLS.name, { minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 14 }]}>
          {area.image_id ? <Picture imageId={area.image_id} size={48} radius={14} /> : <PeachTile glyph={glyph} size={48} radius={14} mark={22} tone={area.active ? 'primaryTint' : 'fill'} color={area.active ? 'primary' : 'textSecondary'} />}
          <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
            <Txt size={16} weight={600} numberOfLines={2} color={area.active ? 'text' : 'textMid'}>
              {area.name}
            </Txt>
            <Txt size={13} weight={500} color="textSecondary" numberOfLines={2}>
              {[area.description, area.floor_name].filter(Boolean).join(' · ')}
            </Txt>
          </View>
        </View>
        <View style={[COLS.kind, { flexDirection: 'row', alignItems: 'center', gap: 8 }]}>
          <Glyph name={glyph} size={17} color="textSecondary" />
          <Txt size={14} weight={500} color={quiet}>
            {kind.label}
          </Txt>
        </View>
        <View style={[COLS.count, { flexDirection: 'row', alignItems: 'center', gap: 8 }]}>
          <Glyph name="tables" size={16} color="textSecondary" />
          <Txt size={14} weight={500} color={quiet} tabular>
            {plural(area.table_count, 'table')}
          </Txt>
        </View>
      </Press>
      <View style={[COLS.state, { flexDirection: 'row', alignItems: 'center', gap: 6 }]}>
        <Toggle quiet accent label={area.active ? `${area.name} is on. Switch off` : `${area.name} is off. Switch on`} value={area.active} disabled={busy} onChange={onSwitch} />
        <Txt size={14} weight={500} color={area.active ? 'text' : 'textSecondary'}>
          {area.active ? 'Active' : 'Off'}
        </Txt>
      </View>
      <View style={[COLS.end, { flexDirection: 'row', justifyContent: 'flex-end', gap: 8 }]}>
        <DropMenu boxed size={38} label={`Actions for ${area.name}`} options={menu} />
        <RoundArrow label={`Open ${area.name}`} onPress={onOpen} />
      </View>
    </View>
  );
}

export function RoundArrow({ label, onPress, glyph = 'chevron-right' }) {
  const t = useTheme();
  return (
    <Press onPress={onPress} hitSlop={3} accessibilityRole="button" accessibilityLabel={label} style={({ hovered }) => ({ width: 38, height: 38, borderRadius: 11, borderWidth: 1, borderColor: t.c.cardLine, alignItems: 'center', justifyContent: 'center', backgroundColor: hovered ? t.c.fill : t.c.card })}>
      <Glyph name={glyph} size={17} color="text" />
    </Press>
  );
}

export function DeskAreas({ ready, floors, areas, matches, narrowed, query, onQuery, filterOn, onFilter, onClear, busy, onSwitch, onAdd, onAddFloor, onEdit, onRemove, onOrder, floorActions, children }) {
  const router = useRouter();
  const many = floors.length > 1;
  const none = ready && narrowed && !areas.some(matches);
  return (
    <Screen header={<AppHeader title="Tables & floors" crumbs={[{ label: 'Tables & floors' }]} right={<DeskButton glyph="layers" title="Add floor" onPress={onAddFloor} />} />}>
      <View style={{ gap: 20 }}>
        <View style={{ flexDirection: 'row', gap: 12 }}>
          <View style={{ flex: 1 }}>
            <SearchField value={query} onChangeText={onQuery} placeholder="Search dining area or table" filter={areas.length > 1 ? { on: filterOn, onPress: onFilter } : undefined} />
          </View>
          <DeskButton variant="primary" glyph="plus" title="Add dining area" onPress={() => onAdd()} style={{ minHeight: 54 }} />
        </View>
        {!ready ? (
          <ListState loading rows={4} rowHeight={82} />
        ) : none ? (
          <NoMatch title="No area matches" onClear={onClear} />
        ) : (
          <View style={{ gap: 12 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingLeft: 9, paddingRight: 19 }}>
              <View style={COLS.handle} />
              <Head style={COLS.name}>Dining area</Head>
              <Head style={COLS.kind}>Type</Head>
              <Head style={COLS.count}>Tables</Head>
              <Head style={COLS.state}>Status</Head>
              <View style={COLS.end} />
            </View>
            {floors.map((floor, index) => {
              const here = areas.filter((a) => a.floor_id === floor.id);
              const shown = here.filter(matches);
              if (narrowed && !shown.length) return null;
              return (
                <View key={floor.id} style={{ gap: 10, paddingTop: many && index ? 8 : 0 }}>
                  {many ? (
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                      <Txt size={14} weight={600} accessibilityRole="header">
                        {floor.name}
                      </Txt>
                      <Txt size={13} weight={500} color="textSecondary" tabular>
                        {plural(here.length, 'area')} · {plural(here.reduce((n, a) => n + (a.table_count || 0), 0), 'table')}
                      </Txt>
                      {floor.active ? null : <Pill label="Off" />}
                      <DropMenu label={`Actions for ${floor.name}`} size={34} options={floorActions(floor, index)} />
                    </View>
                  ) : null}
                  {shown.length ? (
                    <DragList
                      cards={12}
                      data={shown}
                      keyOf={(a) => a.id}
                      disabled={narrowed || shown.length < 2}
                      onReorder={onOrder}
                      renderRow={(area, handle) => (
                        <AreaCard
                          area={area}
                          handle={handle}
                          busy={busy}
                          onOpen={() => router.push(`/more/tables/${area.id}`)}
                          onSwitch={() => onSwitch(area)}
                          menu={[
                            { label: 'Edit dining area', glyph: 'pencil', onPress: () => onEdit(area) },
                            { label: 'Edit layout', glyph: 'tables', onPress: () => router.push(`/more/tables/${area.id}?setup=1`) },
                            { label: 'Remove dining area', glyph: 'trash', tone: 'danger', onPress: () => onRemove(area) },
                          ]}
                        />
                      )}
                    />
                  ) : (
                    <AddRow title={many ? `Add a dining area on ${floor.name}` : 'Add your first dining area'} onPress={() => onAdd(floor.id)} />
                  )}
                </View>
              );
            })}
            {areas.length && !narrowed ? <AddRow title="Add dining area" onPress={() => onAdd()} /> : null}
          </View>
        )}
      </View>
      {children}
    </Screen>
  );
}
