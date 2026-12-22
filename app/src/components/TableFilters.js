// Which tables a page shows (board M3b, "Filters"): the dining areas, ticked a floor at a time or one
// by one, and the kinds of table. The page keeps what is applied; the sheet works on a copy, so
// closing it changes nothing, and "Show N tables" applies the copy.
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { useTheme } from '../theme';
import { plural } from '../lib/format';
import { Txt, Title } from './Txt';
import { Glyph } from './Glyph';
import { BottomSheet } from './BottomSheet';
import { Button } from './Button';
import { Box } from './Lists';

export const TABLE_KINDS = [
  { kind: 'normal', label: 'Normal', glyph: 'table-plain' },
  { kind: 'vip', label: 'VIP', glyph: 'vip' },
  { kind: 'booth', label: 'Booth', glyph: 'booth' },
  { kind: 'outdoor', label: 'Outdoor', glyph: 'tree' },
  { kind: 'custom', label: 'Other', glyph: 'table' },
];
export const kindOf = (table) => (TABLE_KINDS.some((k) => k.kind === table.kind) ? table.kind : 'normal');

// What is applied: areaIds null = every area; kinds empty = every kind.
export const NO_FILTER = { areaIds: null, kinds: [] };
export const tableShown = (filter) => (table) => (!filter.areaIds || filter.areaIds.includes(table.area_id)) && (filter.kinds.length === 0 || filter.kinds.includes(kindOf(table)));
// How many things the filter narrows to (the number on the filter button): each area ticked out of
// the whole, and each kind chosen.
export const filterCount = (filter) => (filter.areaIds ? filter.areaIds.length : 0) + filter.kinds.length;

// A floor's drawing: the sun for a roof or a terrace, a tree for a garden, otherwise the layers.
const floorGlyph = (name = '') => (/roof|terrace/i.test(name) ? 'sun' : /garden|lawn|open/i.test(name) ? 'tree' : 'layers');

function Chip({ label, onRemove }) {
  const t = useTheme();
  return (
    <Pressable
      onPress={onRemove}
      accessibilityRole="button"
      accessibilityLabel={`Stop showing only ${label}`}
      hitSlop={{ top: 6, bottom: 6 }}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 6, height: 32, paddingLeft: 12, paddingRight: 8, borderRadius: t.radius.pill, backgroundColor: t.c.primaryTint, opacity: pressed ? 0.7 : 1 })}
    >
      <Txt size={13} weight={600} color="orangeInk" numberOfLines={1}>
        {label}
      </Txt>
      <Glyph name="close" size={14} color="orangeInk" stroke={2.6} />
    </Pressable>
  );
}

//   visible, onClose
//   value, onApply(value)   what is applied, and the new choice
//   floors, areas           the active floors and the dining areas this person may see
//   tables                  every table (for the counts)
//   kinds                   false: no "Table type" part (a list of bills has no kinds of table)
//   noun, countOf(choice)   what the sheet counts, when it is not tables ("Show 3 bills")
//   perArea(areaId)         how many of them each area has, with countOf
export function TableFilterSheet({ visible, onClose, value, onApply, floors, areas, tables, kinds: withKinds = true, noun = 'table', countOf, perArea }) {
  const t = useTheme();
  const allIds = areas.map((a) => a.id);
  const [areaIds, setAreaIds] = useState(value.areaIds ?? allIds);
  const [kinds, setKinds] = useState(value.kinds);
  // Each time it opens it starts from what is applied.
  useEffect(() => {
    if (!visible) return;
    setAreaIds(value.areaIds ?? areas.map((a) => a.id));
    setKinds(value.kinds);
  }, [visible]); // eslint-disable-line react-hooks/exhaustive-deps

  const whole = tables.filter((x) => x.active && !x.parent_table_id);
  const ticked = new Set(areaIds.filter((id) => allIds.includes(id)));
  const inArea = (id) => (perArea ? perArea(id) : whole.filter((x) => x.area_id === id).length);
  const draft = { areaIds: [...ticked], kinds };
  const shown = countOf ? countOf(draft) : whole.filter(tableShown(draft)).length;
  const toggleArea = (id) => setAreaIds((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]));
  const toggleKind = (kind) => setKinds((list) => (list.includes(kind) ? list.filter((k) => k !== kind) : [...list, kind]));

  // Floors in their order, each with its areas; an area without a floor stands under "Other areas".
  const groups = floors.map((f) => ({ key: `f${f.id}`, name: f.name, areas: areas.filter((a) => a.floor_id === f.id) })).filter((g) => g.areas.length);
  const loose = areas.filter((a) => !floors.some((f) => f.id === a.floor_id));
  if (loose.length) groups.push({ key: 'loose', name: 'Other areas', areas: loose });

  const kindsHere = withKinds ? TABLE_KINDS.map((k) => ({ ...k, count: whole.filter((x) => kindOf(x) === k.kind).length })).filter((k) => k.count > 0) : [];
  const narrowed = ticked.size < allIds.length;
  const apply = () => {
    onApply({ areaIds: narrowed ? [...ticked] : null, kinds: kinds.filter((k) => kindsHere.some((x) => x.kind === k)) });
    onClose();
  };

  const showing = [
    ...(narrowed ? areas.filter((a) => ticked.has(a.id)).map((a) => ({ key: `a${a.id}`, label: a.name, remove: () => toggleArea(a.id) })) : []),
    ...kindsHere.filter((k) => kinds.includes(k.kind)).map((k) => ({ key: k.kind, label: k.label, remove: () => toggleKind(k.kind) })),
  ];

  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      divided
      title={
        <View style={{ gap: 14 }}>
          <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12 }}>
            <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
              <Title accessibilityRole="header">Filters</Title>
              <Txt size={13} weight={500} color="textSecondary">
                Pick what you want to see
              </Txt>
            </View>
            <Pressable
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel="Close"
              hitSlop={4}
              style={({ pressed }) => ({ width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: pressed ? t.c.fill2 : t.c.fill })}
            >
              <Glyph name="close" size={18} color="text" />
            </Pressable>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Txt size={12} weight={600} color="textSecondary">
              Showing
            </Txt>
            {showing.length === 0 ? (
              <Txt size={13} weight={600}>
                Every {noun}
              </Txt>
            ) : (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingRight: 4 }}>
                {showing.map((c) => (
                  <Chip key={c.key} label={c.label} onRemove={c.remove} />
                ))}
              </ScrollView>
            )}
          </View>
        </View>
      }
      footer={
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Button title="Reset" variant="secondary" onPress={() => (setAreaIds(allIds), setKinds([]))} style={{ paddingHorizontal: 24 }} />
          <View style={{ flex: 1 }}>
            <Button title={ticked.size === 0 ? 'Tick an area' : `Show ${plural(shown, noun)}`} disabled={ticked.size === 0} onPress={apply} />
          </View>
        </View>
      }
    >
      <View style={{ gap: 12 }}>
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 12 }}>
          <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
            <Txt size={16} weight={600} accessibilityRole="header">
              Floors & areas
            </Txt>
            <Txt size={12} weight={500} color="textSecondary">
              Tick a whole floor or single areas
            </Txt>
          </View>
          <Pressable onPress={() => setAreaIds(allIds)} accessibilityRole="button" accessibilityLabel="Select every area" hitSlop={8} style={({ pressed }) => ({ minHeight: 32, justifyContent: 'center', opacity: pressed ? 0.6 : 1 })}>
            <Txt size={14} weight={600} color="link">
              Select all
            </Txt>
          </Pressable>
        </View>

        {groups.map((g) => {
          const ids = g.areas.map((a) => a.id);
          const on = ids.filter((id) => ticked.has(id)).length;
          const all = on === ids.length;
          const some = on > 0 && !all;
          const count = ids.reduce((n, id) => n + inArea(id), 0);
          return (
            <View key={g.key} style={[{ borderRadius: 18, borderWidth: 1, borderColor: on ? t.c.primaryEdge : t.c.cardLine, backgroundColor: t.c.card, overflow: 'hidden' }, t.outline]}>
              <Pressable
                onPress={() => setAreaIds((list) => (all ? list.filter((id) => !ids.includes(id)) : [...new Set([...list, ...ids])]))}
                accessibilityRole="checkbox"
                accessibilityLabel={`${g.name}, ${plural(ids.length, 'area')}, ${plural(count, noun)}`}
                accessibilityState={{ checked: all ? true : some ? 'mixed' : false }}
                aria-checked={all ? true : some ? 'mixed' : false}
                style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingHorizontal: 14, backgroundColor: pressed ? t.c.fill : 'transparent' })}
              >
                <View style={{ width: 36, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? t.c.primaryTint : t.c.fill }}>
                  <Glyph name={floorGlyph(g.name)} size={18} color={on ? 'primary' : 'textSecondary'} />
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Txt size={15} weight={600} numberOfLines={1}>
                    {g.name}
                  </Txt>
                  <Txt size={12} weight={500} color="textSecondary" tabular>
                    {plural(ids.length, 'area')} · {plural(count, noun)}
                  </Txt>
                </View>
                <Box checked={all} mixed={some} big />
              </Pressable>
              {g.areas.map((a) => {
                const tick = ticked.has(a.id);
                return (
                  <Pressable
                    key={a.id}
                    onPress={() => toggleArea(a.id)}
                    accessibilityRole="checkbox"
                    accessibilityLabel={`${a.name}, ${plural(inArea(a.id), noun)}`}
                    accessibilityState={{ checked: tick }}
                    aria-checked={tick}
                    style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 49, paddingLeft: 62, paddingRight: 14, borderTopWidth: 1, borderTopColor: t.c.line, backgroundColor: pressed ? t.c.fill : 'transparent' })}
                  >
                    <Txt size={14} weight={tick ? 600 : 500} color={tick ? 'text' : 'textMid'} numberOfLines={1} style={{ flex: 1 }}>
                      {a.name}
                    </Txt>
                    <Txt size={12} weight={500} color="hint" tabular>
                      {plural(inArea(a.id), noun)}
                    </Txt>
                    <Box checked={tick} big />
                  </Pressable>
                );
              })}
            </View>
          );
        })}

        {kindsHere.length > 1 ? (
          <View style={{ gap: 12, paddingTop: 6 }}>
            <View style={{ gap: 2 }}>
              <Txt size={16} weight={600} accessibilityRole="header">
                Table type
              </Txt>
              <Txt size={12} weight={500} color="textSecondary">
                Leave empty to show all types
              </Txt>
            </View>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
              {kindsHere.map((k) => {
                const on = kinds.includes(k.kind);
                return (
                  <Pressable
                    key={k.kind}
                    onPress={() => toggleKind(k.kind)}
                    accessibilityRole="checkbox"
                    accessibilityLabel={`${k.label}, ${plural(k.count, 'table')}`}
                    accessibilityState={{ checked: on }}
                    aria-checked={on}
                    style={({ pressed }) => [
                      { flexBasis: '45%', flexGrow: 1, minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, borderRadius: 16, borderWidth: on ? 2 : 1, borderColor: on ? t.c.primary : t.c.cardLine, backgroundColor: pressed ? t.c.fill : on ? t.c.primaryTint : t.c.card },
                      t.outline,
                    ]}
                  >
                    <View style={{ width: 36, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? t.c.card : t.c.fill }}>
                      <Glyph name={k.glyph} size={18} color={on ? 'primary' : 'text'} />
                    </View>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Txt size={14} weight={600} numberOfLines={1}>
                        {k.label}
                      </Txt>
                      <Txt size={12} weight={500} color="textSecondary" tabular>
                        {plural(k.count, 'table')}
                      </Txt>
                    </View>
                  </Pressable>
                );
              })}
            </View>
          </View>
        ) : null}
      </View>
    </BottomSheet>
  );
}
