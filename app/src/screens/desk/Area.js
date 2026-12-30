// One dining area on a desktop. First its plan as it stands, with what is happening at every table
// (board A5b), or its tables as a list; then its set-up (board A5c): tables are dragged where they
// stand, changed at the side, added and taken away, and nothing is saved until Save layout.
import { useEffect, useMemo, useRef, useState } from 'react';
import { Modal, useWindowDimensions, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useTheme } from '../../theme';
import { Press } from '../../theme/motion';
import { useLive } from '../../store/live';
import { api } from '../../lib/api';
import { toast } from '../../store/toast';
import { useNow } from '../../lib/useNow';
import { useUnsaved } from '../../lib/desk';
import { plural, tableName } from '../../lib/format';
import { TABLE_KINDS, TABLE_SHAPES, tableKind } from '../../lib/floor';
import { Screen } from '../../components/Screen';
import { AppHeader } from '../../components/AppHeader';
import { Txt } from '../../components/Txt';
import { Glyph } from '../../components/Glyph';
import { SearchField } from '../../components/Lists';
import { TextField } from '../../components/TextField';
import { DragList } from '../../components/DragList';
import { useSwitchConfirm } from '../../components/SwitchConfirm';
import { ConfirmSheet } from '../../components/ConfirmSheet';
import { EmptyState } from '../../components/EmptyState';
import { ListState } from '../../components/Feedback';
import { Toggle } from '../../components/Bits';
import { TableFormSheet } from '../../components/AreaSheet';
import { FloorPlan, autoPlace } from '../../components/FloorPlan';
import { DeskButton, DropButton, DropMenu, Groove, NoMatch, PeachTile, Pill } from '../../components/Desk';
import { AREA_GLYPH, RoundArrow } from './Areas';

const BUSY = (x) => x.active && !['free', 'ready', 'needs_payment', 'split'].includes(x.status);
const STATES = [
  { key: 'all', label: 'All', line: 'quietLine', test: () => true },
  { key: 'free', label: 'Free', line: 'amber', test: (x) => x.active && x.status === 'free' },
  { key: 'busy', label: 'Busy', line: 'primary', test: BUSY },
  { key: 'bill', label: 'Bill asked', line: 'link', test: (x) => x.active && x.status === 'needs_payment' },
  { key: 'ready', label: 'Ready', line: 'success', test: (x) => x.active && x.status === 'ready' },
  { key: 'off', label: 'Off', line: 'chair', test: (x) => !x.active },
];
const GLYPH = { normal: 'tables', vip: 'crown', booth: 'booth', outdoor: 'sun', custom: 'table' };
const fail = (err) => toast(err.message, { icon: 'alert-circle-outline', tone: 'error', duration: 5000 });

const Count = ({ glyph, n, word }) => (
  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
    <Glyph name={glyph} size={18} color="textSecondary" />
    <Txt size={14} weight={600} tabular>
      {n}
    </Txt>
    <Txt size={14} weight={500} color="textSecondary">
      {word}
    </Txt>
  </View>
);

// − 100% + : how large the plan is drawn.
function Zoom({ value, onChange }) {
  const t = useTheme();
  const step = (by) => onChange(Math.max(0.6, Math.min(1.5, Math.round((value + by) * 10) / 10)));
  const button = (glyph, by, label, off) => (
    <Press onPress={() => step(by)} disabled={off} accessibilityRole="button" accessibilityLabel={label} style={({ hovered }) => ({ width: 36, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center', opacity: off ? 0.35 : 1, backgroundColor: hovered ? t.c.fill : 'transparent' })}>
      <Glyph name={glyph} size={15} color={by > 0 ? 'primary' : 'text'} />
    </Press>
  );
  return (
    <View style={{ height: 40, flexDirection: 'row', alignItems: 'center', gap: 2, paddingHorizontal: 1, borderRadius: 11, borderWidth: 1, borderColor: t.c.cardLine, backgroundColor: t.c.card }}>
      {button('minus', -0.1, 'Zoom out', value <= 0.6)}
      <Txt size={13} weight={600} tabular accessibilityLiveRegion="polite" style={{ minWidth: 44, textAlign: 'center' }}>
        {Math.round(value * 100)}%
      </Txt>
      {button('plus', 0.1, 'Zoom in', value >= 1.5)}
    </View>
  );
}

export function DeskArea({ id }) {
  const t = useTheme();
  const router = useRouter();
  const { setup } = useLocalSearchParams();
  const { height } = useWindowDimensions();
  const areas = useLive((s) => s.areas);
  const all = useLive((s) => s.tables);
  const synced = useLive((s) => s.synced);
  const now = useNow();
  const [editing, setEditing] = useState(!!setup);
  const [view, setView] = useState('layout');
  const [state, setState] = useState('all');
  const [query, setQuery] = useState('');
  const [kind, setKind] = useState('all');
  const [zoom, setZoom] = useState(1);
  const [full, setFull] = useState(false);
  const [form, setForm] = useState(undefined);
  const [removing, setRemoving] = useState(null);
  const [busy, setBusy] = useState(false);
  const switcher = useSwitchConfirm();

  const area = areas.find((a) => a.id === id);
  if (!area) {
    return (
      <Screen scroll={false} header={<AppHeader title="Dining area" crumbs={[{ label: 'Tables & floors', href: '/more/tables' }, { label: 'Dining area' }]} />}>
        {synced ? <EmptyState art="table" title="This area is no longer there" text="It may have been deleted from another screen." /> : <ListState loading rows={3} rowHeight={120} />}
      </Screen>
    );
  }
  const withParts = all.filter((x) => x.area_id === id);
  const tables = withParts.filter((x) => !x.parent_table_id);
  if (editing) return <Setup area={area} areas={areas} saved={tables} synced={synced} onDone={() => setEditing(false)} />;

  const words = query.trim().toLowerCase();
  const passes = (x) => STATES.find((s) => s.key === state).test(x) && (kind === 'all' || x.kind === kind) && (!words || x.label.toLowerCase().includes(words) || tableKind(x.kind).label.toLowerCase().includes(words));
  const narrowed = state !== 'all' || kind !== 'all' || !!words;
  const shown = tables.filter(passes);
  const seats = tables.filter((x) => x.active).reduce((n, x) => n + x.seats, 0);
  const open = (x) => (x.order_id ? router.push(`/orders/${x.order_id}`) : setForm(x));

  const toggle = (x) => {
    if (x.active && x.status !== 'free') return toast(`${x.label} is in use. Close it first.`, { icon: 'lock-outline', tone: 'error' });
    return switcher.ask({
      name: x.label,
      on: !x.active,
      text: x.active ? `Waiters won’t see ${x.label} until it is switched on again.` : `${x.label} shows for the waiters again.`,
      apply: () => api(`/tables/${x.id}`, { method: 'PATCH', body: { active: !x.active } }).then(() => toast(`${x.label} is ${x.active ? 'switched off' : 'active again'}`, { tone: 'success' })).catch(fail),
    });
  };
  const remove = async () => {
    setBusy(true);
    try {
      await api(`/tables/${removing.id}`, { method: 'DELETE' });
      toast(`${removing.label} deleted`, { tone: 'success' });
    } catch (err) {
      fail(err);
    } finally {
      setBusy(false);
      setRemoving(null);
    }
  };
  const reorder = (rows) => api(`/areas/${id}/tables/order`, { method: 'PUT', body: { ids: rows.map((x) => x.id) } }).catch(fail).finally(() => useLive.getState().syncFloor());

  const plan = (high) => (
    <View>
      <FloorPlan plain brief roomy={high} zoom={zoom} tables={withParts} now={now} onPress={open} onLongPress={(x) => setForm(x)} showAmount={false} dim={narrowed ? (x) => !passes(x) : undefined} />
      <View style={{ position: 'absolute', top: 16, right: 16, flexDirection: 'row', gap: 8 }}>
        <Press onPress={() => setFull(!full)} accessibilityRole="button" accessibilityLabel={full ? 'Leave full screen' : 'Show the plan full screen'} style={({ hovered }) => ({ width: 40, height: 40, borderRadius: 11, borderWidth: 1, borderColor: t.c.cardLine, alignItems: 'center', justifyContent: 'center', backgroundColor: hovered ? t.c.fill : t.c.card })}>
          <Glyph name={full ? 'close' : 'fit'} size={17} color="text" />
        </Press>
        <Zoom value={zoom} onChange={setZoom} />
      </View>
    </View>
  );

  return (
    <Screen
      header={
        <AppHeader
          title={area.name}
          crumbs={[{ label: 'Tables & floors', href: '/more/tables' }, { label: area.name }]}
          lead={<Lead area={area} onBack={() => router.navigate('/more/tables')} />}
          tag={area.active ? null : <Pill label="Off" />}
          right={<Totals tables={tables.length} seats={seats} />}
        />
      }
    >
      <View style={{ gap: 16 }}>
        <View style={{ flexDirection: 'row', gap: 12 }}>
          <View style={{ flex: 1 }}>
            <SearchField value={query} onChangeText={setQuery} placeholder="Search table, e.g. T1, VIP" />
          </View>
          <DropButton tall glyph="filter" label="Table type" value={kind} onChange={setKind} width={200} options={[{ value: 'all', label: 'All types' }, ...TABLE_KINDS.filter((k) => tables.some((x) => x.kind === k.value)).map((k) => ({ value: k.value, label: k.label, note: String(tables.filter((x) => x.kind === k.value).length) }))]} style={{ width: 160 }} />
          <DeskButton variant="tint" glyph="pencil" title="Edit layout" onPress={() => { setView('layout'); setEditing(true); }} style={{ minHeight: 54 }} />
          <DeskButton variant="primary" glyph="plus" title="Add table" onPress={() => setForm(null)} style={{ minHeight: 54 }} />
        </View>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12 }}>
          <Groove label="Table state" value={state} onChange={setState} options={STATES.map((s) => ({ value: s.key, label: `${s.label} ${tables.filter(s.test).length}`, line: s.line }))} />
          <Groove label="View" value={view} onChange={setView} options={[{ value: 'layout', label: 'Layout', glyph: 'floor-view' }, { value: 'list', label: 'Table list', glyph: 'list-view' }]} />
        </View>
        {tables.length === 0 ? (
          <EmptyState art="table" title="No tables here yet" text={`Add the first table to ${area.name}.`} />
        ) : view === 'layout' ? (
          plan(Math.max(520, height - 300))
        ) : shown.length === 0 ? (
          <NoMatch title="No table matches" onClear={() => { setQuery(''); setState('all'); setKind('all'); }} />
        ) : (
          <DragList
            data={shown}
            keyOf={(x) => x.id}
            disabled={narrowed}
            onReorder={reorder}
            inset={20}
            renderRow={(x, handle) => (
              <View dataSet={{ row: '' }} style={{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingLeft: 8, paddingRight: 16 }}>
                {handle}
                <Press onPress={() => setForm(x)} scale={0.995} accessibilityRole="button" accessibilityLabel={`Edit ${x.label}, ${plural(x.seats, 'seat')}, ${tableKind(x.kind).label}${x.active ? '' : ', switched off'}`} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 12 }}>
                  <PeachTile glyph={GLYPH[x.kind] ?? 'tables'} size={40} tone={x.active ? 'primaryTint' : 'fill'} color={x.active ? 'primary' : 'textSecondary'} />
                  <Txt size={15} weight={600} style={{ flex: 1 }}>{x.label}</Txt>
                  <Txt size={14} weight={500} color="textMid" tabular style={{ flex: 1 }}>{plural(x.seats, 'seat')}</Txt>
                  <Txt size={14} weight={500} color="textMid" style={{ flex: 1 }}>{tableKind(x.kind).label}</Txt>
                  <View style={{ flex: 1 }}>{x.active ? <StatePill table={x} /> : <Pill label="Off" />}</View>
                </Press>
                <Toggle quiet accent label={x.active ? `${x.label} is on. Switch off` : `${x.label} is off. Switch on`} value={x.active} disabled={switcher.busy} onChange={() => toggle(x)} />
                <DropMenu
                  boxed
                  size={38}
                  label={`Actions for ${x.label}`}
                  options={[
                    { label: 'Edit table', glyph: 'pencil', onPress: () => setForm(x) },
                    x.order_id ? { label: `View order #${x.order_number}`, glyph: 'receipt', onPress: () => router.push(`/orders/${x.order_id}`) } : null,
                    { label: 'Remove table', glyph: 'trash', tone: 'danger', disabled: x.status !== 'free', note: x.status !== 'free' ? 'In use' : undefined, onPress: () => setRemoving(x) },
                  ]}
                />
              </View>
            )}
          />
        )}
      </View>
      <Modal visible={full} animationType="fade" onRequestClose={() => setFull(false)}>
        <View style={{ flex: 1, padding: 16, backgroundColor: t.c.background }}>{full ? plan(height - 34) : null}</View>
      </Modal>
      <TableFormSheet visible={form !== undefined} table={form} areaId={id} areas={areas} onClose={() => setForm(undefined)} />
      <ConfirmSheet visible={!!removing} title={`Delete ${removing?.label ?? ''}?`} text="The table is removed from the floor. Old orders still show that they were served here." confirmLabel="Delete Table" destructive busy={busy} onConfirm={remove} onClose={() => setRemoving(null)} />
      {switcher.sheet}
    </Screen>
  );
}

function StatePill({ table }) {
  const s = STATES.slice(1).find((x) => x.test(table));
  return <Pill dot label={s?.label ?? 'Split'} tone={{ free: 'warning', busy: 'primary', bill: 'primary', ready: 'success' }[s?.key] ?? 'neutral'} />;
}

const Lead = ({ area, onBack }) => (
  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
    <RoundArrow glyph="chevron-left" label="Back" onPress={onBack} />
    <PeachTile glyph={AREA_GLYPH[area.kind] ?? 'home'} size={48} radius={14} mark={22} />
  </View>
);
function Totals({ tables, seats }) {
  const t = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 18 }}>
      <Count glyph="table" n={tables} word={tables === 1 ? 'table' : 'tables'} />
      <View style={{ width: 1, height: 22, backgroundColor: t.c.cardLine }} />
      <Count glyph="users" n={seats} word={seats === 1 ? 'seat' : 'seats'} />
    </View>
  );
}

// ---------- Setup mode ----------

const KEYS = ['label', 'seats', 'kind', 'shape', 'size', 'active', 'area_id', 'pos_x', 'pos_y'];
const plainRow = (x) => ({ id: x.id, ...Object.fromEntries(KEYS.map((k) => [k, x[k]])), inUse: x.status !== 'free' });
const same = (a, b) => KEYS.every((k) => a[k] === b[k]);

function Setup({ area, areas, saved, synced, onDone }) {
  const t = useTheme();
  const { height } = useWindowDimensions();
  // What it started from, every version since, and which of them is shown.
  const [base, setBase] = useState(null);
  const [steps, setSteps] = useState([]);
  const [at, setAt] = useState(0);
  const [sel, setSel] = useState(null);
  const [zoom, setZoom] = useState(1);
  const [saving, setSaving] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const fresh = useRef(0);
  useEffect(() => {
    if (base || !synced) return;
    // Tables nobody has placed yet get the place they are shown at, so it is kept when saved.
    setBase(saved.map(plainRow));
    setSteps([autoPlace(saved).map(plainRow)]);
  }, [base, synced, saved]);
  const rows = steps[at] ?? [];
  const S = rows.find((x) => x.id === sel) ?? null;
  const put = (next, key) => {
    // Typing a name is one step, not one for every letter.
    const merge = key && steps[at]?.key === key;
    const list = Object.assign([...next], { key });
    setSteps([...steps.slice(0, merge ? at : at + 1), list]);
    setAt(merge ? at : at + 1);
  };
  const patch = (changes, key) => S && put(rows.map((x) => (x.id === S.id ? { ...x, ...changes } : x)), key);
  const changes = useMemo(() => {
    if (!steps.length) return 0;
    const first = steps[0];
    return rows.filter((x) => { const was = first.find((y) => y.id === x.id); return !was || !same(x, was); }).length + first.filter((x) => !rows.some((y) => y.id === x.id)).length;
  }, [rows, steps]);

  useUnsaved(changes);

  // The next free name: after T10 comes T11, and a copy of VIP1 is VIP2.
  const nextName = (like = 'T1') => {
    const stem = like.replace(/\d+$/, '') || 'T';
    const taken = new Set(rows.map((x) => x.label.toLowerCase()));
    let n = Math.max(0, ...rows.map((x) => (x.label.startsWith(stem) ? Number(x.label.slice(stem.length)) || 0 : 0))) + 1;
    while (taken.has(`${stem}${n}`.toLowerCase())) n += 1;
    return `${stem}${n}`.slice(0, 12);
  };
  const freeSpot = () => {
    for (let r = 0; r < 6; r += 1) for (let c = 0; c < 5; c += 1) {
      const [x, y] = [0.1 + c * 0.2, 0.1 + r * 0.16];
      if (!rows.some((o) => Math.abs(o.pos_x - x) < 0.17 && Math.abs(o.pos_y - y) < 0.14)) return { pos_x: x, pos_y: y };
    }
    return { pos_x: 0.5, pos_y: 0.5 };
  };
  const add = (from) => {
    fresh.current -= 1; // a table that is not saved yet has a number below nought
    const row = { label: nextName(from?.label), seats: 4, kind: 'normal', shape: 'square', size: 'medium', active: true, area_id: area.id, ...(from ? { seats: from.seats, kind: from.kind, shape: from.shape, size: from.size } : null), ...freeSpot(), id: fresh.current, inUse: false };
    put([...rows, row]);
    setSel(row.id);
  };
  const names = rows.map((x) => x.label.trim().toLowerCase());
  const badName = (x) => (!x.label.trim() ? 'Give the table a name' : names.filter((n) => n === x.label.trim().toLowerCase()).length > 1 ? 'Another table has this name' : null);
  const wrong = rows.find(badName);
  const save = async () => {
    if (wrong) {
      setSel(wrong.id);
      return toast(badName(wrong), { icon: 'alert-circle-outline', tone: 'error' });
    }
    setSaving(true);
    try {
      await api(`/areas/${area.id}/setup`, {
        method: 'PUT',
        body: {
          tables: rows.map((x) => ({ id: x.id > 0 ? x.id : null, label: x.label.trim(), seats: x.seats, kind: x.kind, shape: x.shape, size: x.size, active: x.active, area_id: x.area_id, x: x.pos_x, y: x.pos_y })),
          removed: base.filter((x) => !rows.some((y) => y.id === x.id)).map((x) => x.id),
        },
      });
      await useLive.getState().syncFloor();
      toast('Layout saved', { tone: 'success' });
      onDone();
    } catch (err) {
      fail(err);
    } finally {
      setSaving(false);
    }
  };
  const leave = () => (changes ? setLeaving(true) : onDone());
  const icon = (glyph, label, off, onPress) => (
    <Press onPress={onPress} disabled={off} accessibilityRole="button" accessibilityLabel={label} style={({ hovered }) => ({ width: 40, height: 40, borderRadius: 10, alignItems: 'center', justifyContent: 'center', opacity: off ? 0.3 : 1, backgroundColor: hovered ? t.c.fill : 'transparent' })}>
      <Glyph name={glyph} size={18} color="text" />
    </Press>
  );
  const seats = rows.filter((x) => x.active).reduce((n, x) => n + x.seats, 0);
  const high = Math.max(520, height - 290);

  return (
    <Screen
      header={
        <AppHeader
          title={area.name}
          onBack={leave}
          quietBack
          crumbs={[{ label: 'Tables & floors', onPress: changes ? leave : undefined, href: changes ? undefined : '/more/tables' }, { label: area.name, onPress: leave }, { label: 'Setup' }]}
          lead={<Lead area={area} onBack={leave} />}
          tag={<Pill dot label="Setup mode" tone="primary" />}
          right={<Totals tables={rows.length} seats={seats} />}
        />
      }
    >
      <View style={{ gap: 16 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          {changes ? (
            <View style={{ height: 44, flexDirection: 'row', alignItems: 'center', gap: 10, paddingLeft: 14, paddingRight: 4, borderRadius: 14, borderWidth: 1, borderColor: t.c.cardLine, backgroundColor: t.c.card }}>
              <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: t.c.primary }} />
              <Txt size={14} weight={500} color="textSecondary" tabular accessibilityLiveRegion="polite">
                {plural(changes, 'unsaved change')}
              </Txt>
              <View style={{ width: 1, height: 22, backgroundColor: t.c.cardLine }} />
              <Press onPress={() => put(steps[0])} accessibilityRole="button" accessibilityLabel="Revert all changes" style={({ hovered }) => ({ height: 36, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, borderRadius: 10, backgroundColor: hovered ? t.c.fill : 'transparent' })}>
                <Glyph name="restore" size={16} color="text" />
                <Txt size={14} weight={600}>Revert</Txt>
              </Press>
            </View>
          ) : (
            <View style={{ height: 44, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 6 }}>
              <Glyph name="check" size={16} color="successText" />
              <Txt size={14} weight={500} color="successText">All changes saved</Txt>
            </View>
          )}
          <View style={{ flex: 1 }} />
          <DeskButton glyph="plus" title="Add table" onPress={() => add()} />
          <DeskButton variant="primary" glyph="check" title="Save layout" disabled={!changes} busy={saving} onPress={save} />
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'stretch', gap: 16 }}>
          <View style={[{ flex: 1, minWidth: 0, borderRadius: 24, borderWidth: 1, borderColor: t.c.cardLine, backgroundColor: t.c.card, overflow: 'hidden' }, t.outline]}>
            <View style={{ height: 60, flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 14 }}>
              {icon('undo', 'Undo', at === 0, () => setAt(at - 1))}
              {icon('redo', 'Redo', at >= steps.length - 1, () => setAt(at + 1))}
              <View style={{ flex: 1 }} />
              <Zoom value={zoom} onChange={setZoom} />
            </View>
            <View style={{ margin: -1 }}>
              <FloorPlan plain roomy={high} editable zoom={zoom} tables={rows} selectedId={sel} onPress={(x) => setSel(x.id)} onMove={(tableId, x, y) => { setSel(tableId); put(rows.map((r) => (r.id === tableId ? { ...r, pos_x: x, pos_y: y } : r))); }} />
            </View>
          </View>
          <View style={[{ width: 300, padding: 20, gap: 18, borderRadius: t.radius.card, borderWidth: 1, borderColor: t.c.cardLine, backgroundColor: t.c.card }, t.outline]}>
            {S ? (
              <>
                <View style={{ flexDirection: 'row', gap: 12 }}>
                  <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                    <Txt size={20} weight={600} accessibilityRole="header" numberOfLines={1}>{S.label || 'New table'}</Txt>
                    <Txt size={13} weight={500} color="textSecondary">{plural(S.seats, 'seat')} · {tableKind(S.kind).label}{S.active ? '' : ' · Off'}</Txt>
                  </View>
                  {icon('close', 'Close', false, () => setSel(null))}
                </View>
                <Field label="Name"><TextField plain accessibilityLabel="Name" value={S.label} error={badName(S) ?? undefined} onChangeText={(label) => patch({ label }, `name${S.id}`)} autoCapitalize="characters" maxLength={12} /></Field>
                <Field label="Shape"><Shapes value={S.shape} onChange={(shape) => patch({ shape })} /></Field>
                <Field label="Seats"><Seats value={S.seats} onChange={(n) => patch({ seats: n })} /></Field>
                {areas.length > 1 ? (
                  <Field label="Area">
                    <DropButton label="Area" value={S.area_id} onChange={(area_id) => (S.inUse ? toast(`${tableName(S.label)} is in use. Close it before moving it.`, { icon: 'lock-outline', tone: 'error' }) : patch({ area_id }))} options={areas.map((a) => ({ value: a.id, label: a.name }))} />
                    {S.area_id !== area.id ? <Txt size={12} weight={500} color="textSecondary">It moves to {areas.find((a) => a.id === S.area_id)?.name} when you save.</Txt> : null}
                  </Field>
                ) : null}
                <Field label="Type"><DropButton label="Type" value={S.kind} onChange={(k) => patch({ kind: k })} options={TABLE_KINDS.map(({ value, label }) => ({ value, label }))} /></Field>
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                  <Txt size={13} weight={600}>Active</Txt>
                  <Toggle quiet accent label={`${S.label} is ${S.active ? 'on' : 'off'}`} value={S.active} disabled={S.inUse} onChange={() => patch({ active: !S.active })} />
                </View>
                {S.inUse ? <Txt size={12} weight={500} color="textSecondary">Guests are here now: it can be switched off, moved to another area or deleted once it is free.</Txt> : null}
                <View style={{ flex: 1 }} />
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingTop: 10, borderTopWidth: 1, borderTopColor: t.c.line }}>
                  <Words glyph="copy" title="Duplicate" onPress={() => add(S)} />
                  <Words glyph="trash" title="Delete" tone="errorText" disabled={S.inUse} onPress={() => { put(rows.filter((x) => x.id !== S.id)); setSel(null); }} />
                </View>
              </>
            ) : (
              <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10, paddingHorizontal: 12 }}>
                <PeachTile glyph="tables" size={56} radius={16} tone="background" color="textSecondary" />
                <Txt size={16} weight={600} center>Select a table</Txt>
                <Txt size={13} weight={500} color="textSecondary" center>Click a table on the floor to change its seats, shape or type. Drag it to where it stands in the room.</Txt>
              </View>
            )}
          </View>
        </View>
      </View>
      <ConfirmSheet visible={leaving} title="Leave without saving?" text={`${plural(changes, 'change')} to ${area.name} will be lost.`} confirmLabel="Leave" destructive onConfirm={() => { setLeaving(false); onDone(); }} onClose={() => setLeaving(false)} />
    </Screen>
  );
}

const Field = ({ label, children }) => (
  <View style={{ gap: 8 }}>
    <Txt size={13} weight={600}>{label}</Txt>
    {children}
  </View>
);

function Words({ glyph, title, tone = 'text', onPress, disabled }) {
  return (
    <Press onPress={onPress} disabled={disabled} accessibilityRole="button" accessibilityLabel={title} style={({ hovered }) => ({ minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 8, opacity: disabled ? 0.4 : hovered ? 0.7 : 1 })}>
      <Glyph name={glyph} size={17} color={tone} />
      <Txt size={14} weight={600} color={tone}>{title}</Txt>
    </Press>
  );
}

const OUTLINE = { square: [16, 16, 4], round: [16, 16, 8], rectangle: [22, 12, 4], booth: [22, 14, 7] };
function Shapes({ value, onChange }) {
  const t = useTheme();
  // The booth shape is offered only to a table that has it already.
  const list = TABLE_SHAPES.filter((x) => x.value !== 'booth' || value === 'booth');
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel="Table shape" style={{ height: 64, flexDirection: 'row', gap: 2, padding: 4, borderRadius: 14, backgroundColor: t.c.track }}>
      {list.map((x) => {
        const on = x.value === value;
        const [w, h, r] = OUTLINE[x.value];
        return (
          <Press key={x.value} onPress={() => onChange(x.value)} accessibilityRole="radio" aria-checked={on} accessibilityState={{ checked: on }} accessibilityLabel={x.label} style={({ hovered }) => [{ flex: 1, borderRadius: 10, alignItems: 'center', justifyContent: 'center', gap: 5, backgroundColor: on ? t.c.card : hovered ? t.c.fill2 : 'transparent' }, on && t.name === 'light' ? { boxShadow: '0px 2px 6px rgba(24, 24, 27, 0.08)' } : null, t.outline ? [t.outline, on ? null : { borderColor: 'transparent' }] : null]}>
            <View style={{ width: w, height: h, borderRadius: r, borderWidth: 2, borderColor: on ? t.c.primary : t.c.hint }} />
            <Txt size={12} weight={600} color={on ? 'text' : 'textSecondary'}>{x.value === 'rectangle' ? 'Long' : x.label}</Txt>
          </Press>
        );
      })}
    </View>
  );
}

function Seats({ value, onChange }) {
  const t = useTheme();
  const button = (glyph, by, label) => {
    const off = value + by < 1 || value + by > 50;
    return (
      <Press onPress={() => onChange(value + by)} disabled={off} hitSlop={5} accessibilityRole="button" accessibilityLabel={label} style={({ hovered }) => ({ width: 36, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center', opacity: off ? 0.4 : 1, backgroundColor: hovered && !off ? (by > 0 ? t.c.primaryLine : t.c.fill2) : by > 0 ? t.c.primaryTint : t.c.background })}>
        <Glyph name={glyph} size={16} color={by > 0 ? 'primary' : 'text'} />
      </Press>
    );
  };
  return (
    <View style={{ height: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 6, borderRadius: 14, borderWidth: 1, borderColor: t.c.cardLine }}>
      {button('minus', -1, 'Fewer seats')}
      <Txt size={18} weight={600} tabular accessibilityLiveRegion="polite">{value}</Txt>
      {button('plus', 1, 'More seats')}
    </View>
  );
}
