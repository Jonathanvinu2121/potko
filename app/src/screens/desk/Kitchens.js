// Kitchens on a desktop (boards A7, A7b): the kitchens in a column that folds away to a rail, and the
// chosen one beside it: what it has on now, who cooks there, and which dishes are sent to it.
import { useEffect, useMemo, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useTheme } from '../../theme';
import { Enter, Press } from '../../theme/motion';
import { useAuth, useCan } from '../../store/auth';
import { useLive } from '../../store/live';
import { useMenuAdmin } from '../../store/menu';
import { api } from '../../lib/api';
import { toast } from '../../store/toast';
import { useFold } from '../../lib/desk';
import { useNow } from '../../lib/useNow';
import { kitchenGlyph, limitsOf, openTickets } from '../../lib/kitchen';
import { plural } from '../../lib/format';
import { Screen } from '../../components/Screen';
import { AppHeader } from '../../components/AppHeader';
import { Txt } from '../../components/Txt';
import { Glyph } from '../../components/Glyph';
import { SearchField } from '../../components/Lists';
import { SwitchMark } from '../../components/Forms';
import { ListState } from '../../components/Feedback';
import { Avatar } from '../../components/Picture';
import { TextField } from '../../components/TextField';
import { BottomSheet } from '../../components/BottomSheet';
import { Button } from '../../components/Button';
import { ConfirmSheet } from '../../components/ConfirmSheet';
import { useSwitchConfirm } from '../../components/SwitchConfirm';
import { DeskButton, DropMenu, FoldHandle, Groove, NoMatch, PeachTile, Pill, TextToggle } from '../../components/Desk';
import { DotLine } from './DeskBill';

const fail = (err) => toast(err.message, { icon: 'alert-circle-outline', tone: 'error', duration: 5000 });

// How a kitchen does today: [dot, ink, words]. Its minutes per dish against the time it should take.
function pace(k) {
  if (!k.active) return ['floorDot', 'textSecondary', 'Paused'];
  if (k.prep == null) return ['floorDot', 'textSecondary', 'Nothing cooked yet'];
  const slow = k.prep > (k.target_minutes ?? k.limits.late);
  return [slow ? 'error' : 'success', slow ? 'errorText' : 'textMid', `Avg ${k.prep || '<1'} min`];
}

function Pace({ kitchen }) {
  const t = useTheme();
  const [dot, ink, words] = pace(kitchen);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, flexShrink: 1 }}>
      <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: t.c[dot] }} />
      <Txt size={13} weight={500} color={ink} tabular numberOfLines={1}>{words}</Txt>
    </View>
  );
}

function KitchenCard({ kitchen: k, on, onPress }) {
  const t = useTheme();
  return (
    <Press scale={0.99} onPress={onPress} accessibilityRole="button" aria-current={on ? 'true' : undefined} accessibilityLabel={`${k.name}, ${plural(k.item_count, 'dish', 'dishes')}, ${plural(k.chefs.length, 'chef')}, ${pace(k)[2]}`} style={({ hovered }) => [{ gap: 10, paddingVertical: 11, paddingHorizontal: 14, borderRadius: 16, borderWidth: on ? 2 : 1, margin: on ? 0 : 1, borderColor: on ? t.c.primary : hovered ? t.c.chair : t.c.cardLine, backgroundColor: on ? t.c.primaryWash : t.c.card, opacity: k.active ? 1 : 0.7 }, on ? null : t.lift]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <PeachTile glyph={kitchenGlyph(k)} size={34} radius={10} mark={17} tone={on ? 'primaryTint' : 'fill'} color={on ? 'primary' : 'textMid'} />
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <Txt size={15} weight={600} numberOfLines={2}>{k.name}</Txt>
          <Txt size={13} weight={500} color="textSecondary" numberOfLines={1} tabular>{k.is_default ? 'Default · ' : ''}{plural(k.item_count, 'dish', 'dishes')}</Txt>
        </View>
        <Pill dot label={k.active ? 'Open' : 'Paused'} tone={k.active ? 'success' : 'neutral'} />
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <View style={{ flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Txt size={13} weight={k.chefs.length ? 500 : 600} color={k.chefs.length ? 'textSecondary' : 'warningText'} tabular>{k.chefs.length ? plural(k.chefs.length, 'chef') : 'No chef'}</Txt>
          <Pace kitchen={k} />
        </View>
        <View style={{ width: 28, height: 28, borderRadius: 9, alignItems: 'center', justifyContent: 'center', borderWidth: on ? 0 : 1, borderColor: t.c.cardLine, backgroundColor: on ? t.c.primary : t.c.card }}>
          <Glyph name="arrow-right" size={16} color={on ? 'onPrimary' : 'text'} />
        </View>
      </View>
    </Press>
  );
}

function RailKitchen({ kitchen: k, on, onPress }) {
  const t = useTheme();
  const [over, setOver] = useState(false);
  return (
    <View style={{ zIndex: over ? 5 : 0 }}>
      <Press onPress={onPress} onHoverIn={() => setOver(true)} onHoverOut={() => setOver(false)} onFocus={() => setOver(true)} onBlur={() => setOver(false)} accessibilityRole="button" aria-current={on ? 'true' : undefined} accessibilityLabel={`${k.name}, ${pace(k)[2]}`} style={{ width: 72, height: 64, paddingHorizontal: 4, borderRadius: 14, borderWidth: on ? 1.5 : 1, borderColor: on ? t.c.primary : t.c.cardLine, alignItems: 'center', justifyContent: 'center', gap: 4, opacity: k.active ? 1 : 0.7, backgroundColor: on ? t.c.primaryWash : t.c.card }}>
        <View style={{ position: 'absolute', top: 8, right: 8, width: 7, height: 7, borderRadius: 4, backgroundColor: t.c[k.active ? 'success' : 'floorDot'] }} />
        <Glyph name={kitchenGlyph(k)} size={18} color={on ? 'primary' : 'textMid'} />
        <Txt size={11} weight={600} color={on ? 'orangeInk' : 'text'} numberOfLines={1}>{k.short_name || k.name.split(' ')[0]}</Txt>
      </Press>
      {over ? (
        <View style={{ position: 'absolute', left: 84, top: 0, width: 260, gap: 10, paddingVertical: 14, paddingHorizontal: 16, borderRadius: 16, borderWidth: 1, borderColor: t.c.cardLine, backgroundColor: t.c.card, boxShadow: `0px 12px 32px ${t.c.shadow}`, pointerEvents: 'none' }}>
          <Txt size={14} weight={600} numberOfLines={2}>{k.name}</Txt>
          <Txt size={12} weight={500} color="textSecondary">{plural(k.item_count, 'dish', 'dishes')} · {plural(k.chefs.length, 'chef')}</Txt>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingTop: 10, borderTopWidth: 1, borderTopColor: t.c.line }}>
            <Txt size={12} weight={500} color="textSecondary" tabular>{plural(k.tickets.length, 'open KOT')}</Txt>
            <Pace kitchen={k} />
          </View>
        </View>
      ) : null}
    </View>
  );
}

function Fact({ label, value, unit, sub, ink = 'text', first }) {
  const t = useTheme();
  return (
    <View accessible accessibilityLabel={`${label}: ${value}${unit ?? ''}. ${sub}`} style={{ flex: 1, minWidth: 0, gap: 1, paddingVertical: 0, paddingHorizontal: 14, borderLeftWidth: first ? 0 : 1, borderLeftColor: t.c.cardLine }}>
      <Txt size={12} weight={600} color="textSecondary">{label}</Txt>
      <Txt size={20} weight={600} color={ink} tabular>{value}{unit ? <Txt size={value === '–' ? 13 : 20} weight={600} color={ink}>{unit}</Txt> : null}</Txt>
      <Txt size={12} weight={500} color="textSecondary" tabular numberOfLines={1}>{sub}</Txt>
    </View>
  );
}

const Part = ({ title, onEdit, label, children }) => (
  <View style={{ gap: 6 }}>
    <View style={{ minHeight: 30, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
      <Txt size={14} weight={600} accessibilityRole="header">{title}</Txt>
      {onEdit ? <DeskButton small glyph="pencil" title="Edit" label={label} onPress={onEdit} /> : null}
    </View>
    {children}
  </View>
);

function Detail({ kitchen: k, fallback, people, groups, wide, may, busy, onSwitch, onEdit, onScreen, menu }) {
  const t = useTheme();
  const late = k.tickets.filter((x) => x.minutes >= k.limits.late).length;
  const oldest = Math.max(0, ...k.tickets.map((x) => x.minutes));
  const target = k.target_minutes;
  const chefs = (
    <Part title="Chefs" label={`Edit the chefs of ${k.name}`} onEdit={may.chefs ? () => onEdit('chefs') : null}>
      {k.chefs.length ? (
        <View>
          {k.chefs.map((c) => {
            const person = people?.find((p) => p.id === c.id);
            return (
              <View key={c.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6, borderTopWidth: 1, borderTopColor: t.c.line }}>
                <Avatar name={c.name} imageId={person?.image_id} role="chef" size={30} />
                <Txt size={14} weight={600} numberOfLines={2} style={{ flex: 1 }}>{c.name}</Txt>
                {person ? <Pill dot label={person.online ? 'Signed in' : 'Away'} tone={person.online ? 'success' : 'neutral'} /> : null}
              </View>
            );
          })}
        </View>
      ) : (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14, borderRadius: 14, backgroundColor: t.c.warningTint }}>
          <Glyph name="alert" size={17} color="warningText" />
          <Txt size={13} weight={600} color="warningText" style={{ flex: 1 }}>Nobody works here yet, so its tickets are seen by no one.</Txt>
        </View>
      )}
    </Part>
  );
  const dishes = may.dishes ? (
    <Part title="Dishes sent here" label={`Edit the dishes of ${k.name}`} onEdit={() => onEdit('dishes')}>
      {groups.length ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {groups.map((g) => (
            <View key={g.name} style={[{ height: 30, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 11, borderRadius: 10, borderWidth: 1, borderColor: t.c.cardLine }, t.outline]}>
              <Txt size={13} weight={600}>{g.name}</Txt>
              <Txt size={13} weight={500} color="textSecondary" tabular>{g.count}</Txt>
            </View>
          ))}
        </View>
      ) : (
        <Txt size={13} weight={500} color="textSecondary">No dish is sent here yet.</Txt>
      )}
    </Part>
  ) : null;
  return (
    <View style={[{ flex: 1, borderRadius: t.radius.card, backgroundColor: t.c.card, overflow: 'hidden' }, t.lift, t.outline]}>
      <ScrollView keyboardShouldPersistTaps="handled" style={{ flex: 1 }} contentContainerStyle={{ paddingVertical: 12, paddingHorizontal: 18, gap: 12 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingBottom: 10, borderBottomWidth: 1, borderBottomColor: t.c.line }}>
          <PeachTile glyph={kitchenGlyph(k)} size={42} radius={12} mark={20} />
          <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <Txt size={20} weight={600} accessibilityRole="header" numberOfLines={2} style={{ flexShrink: 1 }}>{k.name}</Txt>
              {k.is_default ? <Pill label="Default" tone="strong" style={{ alignSelf: 'center' }} /> : null}
            </View>
            <DotLine size={13} facts={[k.location, plural(k.item_count, 'dish', 'dishes')].filter(Boolean)} />
          </View>
          <Press onPress={() => onSwitch(!k.active)} disabled={busy} accessibilityRole="switch" accessibilityLabel={`${k.name} is taking orders`} accessibilityState={{ checked: k.active }} aria-checked={k.active} style={({ hovered }) => ({ height: 36, flexDirection: 'row', alignItems: 'center', gap: 10, paddingLeft: 16, paddingRight: 8, borderRadius: 18, borderWidth: 1, borderColor: t.c.cardLine, backgroundColor: hovered ? t.c.background : t.c.card })}>
            <Txt size={13} weight={600}>{k.active ? 'Taking orders' : 'Paused'}</Txt>
            <SwitchMark value={k.active} />
          </Press>
          {menu.length ? <DropMenu boxed size={36} label={`Actions for ${k.name}`} options={menu} width={250} /> : null}
        </View>
        {k.active ? null : (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12, paddingHorizontal: 16, borderRadius: 14, borderWidth: 1, borderColor: t.c.cardLine, backgroundColor: t.c.background }}>
            <Glyph name="pause" size={17} color="textMid" />
            <Txt size={13} weight={500} color="textMid" style={{ flex: 1 }}>Paused. New orders for these dishes go to <Txt size={13} weight={600}>{fallback?.name ?? 'the default kitchen'}</Txt> until you turn it back on.</Txt>
          </View>
        )}
        <View style={{ flexDirection: 'row', paddingVertical: 9, borderRadius: 15, borderWidth: 1, borderColor: t.c.cardLine, backgroundColor: t.c.background }}>
          <Fact first label="Open KOTs" value={k.tickets.length} sub={k.tickets.length ? `${plural(k.tickets.reduce((n, x) => n + x.dishes, 0), 'dish', 'dishes')} to make` : 'Nothing waiting'} />
          <Fact label="Avg prep time" value={k.prep === 0 ? '<1' : (k.prep ?? '–')} unit={k.prep == null ? null : ' min'} ink={k.prep != null && target && k.prep > target ? 'errorText' : 'text'} sub={k.prep == null ? 'Nothing cooked today' : target ? `Target ${target} min` : `${plural(k.made, 'dish', 'dishes')} today`} />
          <Fact label="Running late" value={late} ink={late ? 'errorText' : 'text'} sub={late ? `Longest ${oldest} min` : k.tickets.length ? 'All on time' : `Late after ${k.limits.late} min`} />
        </View>
        {wide ? (
          <View style={{ flexDirection: 'row', gap: 28 }}>
            <View style={{ flex: 1, minWidth: 0 }}>{chefs}</View>
            <View style={{ flex: 1, minWidth: 0 }}>{dishes}</View>
          </View>
        ) : (
          <>
            {chefs}
            {dishes}
          </>
        )}
      </ScrollView>
      <View style={{ flexDirection: 'row', gap: 12, paddingVertical: 9, paddingHorizontal: 18, borderTopWidth: 1, borderTopColor: t.c.line }}>
        <DeskButton glyph="screen" title="Open kitchen screen" onPress={onScreen} style={{ flexGrow: 1, flexShrink: 0, minHeight: 42 }} />
        <DeskButton variant="primary" glyph="pencil" title="Edit kitchen" onPress={() => onEdit()} style={{ flex: 2, minHeight: 42, borderRadius: 13 }} />
      </View>
    </View>
  );
}

export function DeskKitchens() {
  const router = useRouter();
  const now = useNow();
  const delay = useAuth((s) => s.restaurant?.settings?.kitchen_delay_minutes) ?? 15;
  const may = { dishes: useCan('menu.manage'), chefs: useCan('staff.manage') };
  const maySeeStaff = useCan('staff.view');
  const terminals = useLive((s) => s.terminals);
  const orders = useLive((s) => s.orders);
  const synced = useLive((s) => s.synced);
  const { categories, items, load } = useMenuAdmin();
  const [today, setToday] = useState([]);
  const [people, setPeople] = useState(null);
  const [query, setQuery] = useState('');
  const [state, setState] = useState('all');
  const [busiest, setBusiest] = useState(true);
  const [chosen, setChosen] = useState(null);
  const [folded, fold] = useFold('potko.kitchens');
  const [adding, setAdding] = useState(null); // the name typed, while the dialog is open
  const [removing, setRemoving] = useState(null);
  const [busy, setBusy] = useState(false);
  const switcher = useSwitchConfirm();

  useEffect(() => {
    if (may.dishes) load();
  }, [may.dishes, load]);
  useEffect(() => {
    if (maySeeStaff) api('/users').then((r) => setPeople(r.users)).catch(() => {});
  }, [maySeeStaff]);
  // The minutes per dish follow the kitchen: read again whenever a dish is made.
  const made = orders.reduce((n, o) => n + o.items.filter((i) => i.ready_at).length, 0);
  useEffect(() => {
    api('/terminals/today').then((r) => setToday(r.kitchens)).catch(() => {});
  }, [made]);

  const fallback = terminals.find((k) => k.is_default);
  const cooks = (item, k) => (item.terminal_ids?.length ? item.terminal_ids.includes(k.id) : k.id === fallback?.id);
  const all = useMemo(
    () => terminals.map((k) => {
      const day = today.find((d) => d.id === k.id);
      return { ...k, chefs: k.chefs ?? [], tickets: openTickets(orders, k.id, now), prep: day?.minutes ?? null, made: day?.dishes ?? 0, limits: limitsOf([k], delay) };
    }),
    [terminals, today, orders, now, delay]
  );
  const words = query.trim().toLowerCase();
  const matches = (k) => !words || [k.name, k.short_name, k.location, ...k.chefs.map((c) => c.name)].some((x) => x?.toLowerCase().includes(words)) || (may.dishes && items.some((i) => i.name.toLowerCase().includes(words) && cooks(i, k)));
  const found = all.filter(matches);
  const count = { all: found.length, on: found.filter((k) => k.active).length, off: found.filter((k) => !k.active).length };
  const shown = found.filter((k) => state === 'all' || (state === 'on') === k.active).sort((a, b) => (busiest ? b.active - a.active || b.tickets.length - a.tickets.length : 0) || a.sort - b.sort || a.id - b.id);
  const cur = shown.find((k) => k.id === chosen) ?? shown.find((k) => k.is_default) ?? shown[0];
  const refresh = () => useLive.getState().syncFloor();
  const change = async (k, body, said) => {
    setBusy(true);
    try {
      await api(`/terminals/${k.id}`, { method: 'PATCH', body });
      toast(said, { tone: 'success' });
      await refresh();
    } catch (err) {
      fail(err);
    } finally {
      setBusy(false);
    }
  };
  const turn = (k, on) => {
    if (!on && k.is_default) return toast('This is the default kitchen. Make another kitchen the default before pausing it.', { icon: 'alert-circle-outline', duration: 5000 });
    return switcher.ask({ name: k.name, on, verb: on ? 'Reopen' : 'Pause', text: on ? 'Its dishes come here again from the next order.' : `New orders for its dishes go to ${fallback?.name ?? 'the default kitchen'} until you turn it back on.`, apply: () => change(k, { active: on }, on ? `${k.name} is taking orders` : `${k.name} is paused`) });
  };
  const add = async () => {
    setBusy(true);
    try {
      const { id } = await api('/terminals', { method: 'POST', body: { name: adding } });
      await refresh();
      setAdding(null);
      toast('Kitchen added. Give it dishes and a chef next.', { tone: 'success', duration: 4000 });
      router.push(`/more/kitchens/${id}`);
    } catch (err) {
      fail(err);
    } finally {
      setBusy(false);
    }
  };
  const remove = async () => {
    setBusy(true);
    try {
      await api(`/terminals/${removing.id}`, { method: 'DELETE' });
      toast(`${removing.name} deleted`, { tone: 'success' });
      await refresh();
    } catch (err) {
      fail(err);
    } finally {
      setBusy(false);
      setRemoving(null);
    }
  };
  const groups = cur ? categories.map((c) => ({ name: c.name, count: items.filter((i) => i.category_id === c.id && cooks(i, cur)).length })).filter((g) => g.count) : [];
  const kots = all.reduce((n, k) => n + k.tickets.length, 0);

  return (
    <Screen fixed tight header={<AppHeader title="Kitchens" crumbs={[{ label: 'Kitchens' }]} />}>
      <View style={{ flex: 1, minHeight: 0, gap: 9 }}>
        <View style={{ flexDirection: 'row', gap: 12 }}>
          <SearchField value={query} onChangeText={setQuery} placeholder={may.dishes ? 'Search kitchen, dish or chef' : 'Search kitchen or chef'} style={{ flex: 1, minHeight: 42, paddingVertical: 0, borderRadius: 14 }} />
          <DeskButton variant="primary" glyph="plus" title="Add kitchen" onPress={() => setAdding('')} style={{ minHeight: 42 }} />
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          <Groove height={36} label="Which kitchens" value={state} onChange={setState} options={[{ value: 'all', label: `All ${count.all}` }, { value: 'on', label: `Taking orders ${count.on}` }, { value: 'off', label: `Paused ${count.off}` }]} />
          <Txt size={13} weight={500} color="textSecondary" tabular>{plural(kots, 'open KOT')} right now</Txt>
        </View>
        {!synced ? (
          <ListState loading rowHeight={118} />
        ) : !cur ? (
          terminals.length ? <NoMatch title="No kitchen matches" onClear={() => { setQuery(''); setState('all'); }} /> : <ListState empty art="pot" title="No kitchen yet" text="Add the first one. Every dish is sent to a kitchen, and chefs see the tickets of theirs." />
        ) : (
          <View style={{ flex: 1, minHeight: 0, flexDirection: 'row', gap: folded ? 16 : 24 }}>
            {folded ? (
              <Enter key="rail" style={{ width: 72, gap: 8, zIndex: 4 }}>
                <View style={{ height: 32, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
                  <Txt size={13} weight={600}>All</Txt>
                  <Pill label={String(shown.length)} tone="primary" style={{ minHeight: 20, paddingHorizontal: 6, alignSelf: 'center' }} />
                </View>
                {shown.map((k) => <RailKitchen key={k.id} kitchen={k} on={k.id === cur.id} onPress={() => setChosen(k.id)} />)}
              </Enter>
            ) : (
              <Enter key="list" style={{ width: 300, minHeight: 0, gap: 10 }}>
                <View style={{ minHeight: 32, flexDirection: 'row', alignItems: 'center', gap: 6, paddingLeft: 4, paddingRight: 10 }}>
                  <Txt size={16} weight={600} accessibilityRole="header" style={{ flex: 1 }}>Kitchens ({shown.length})</Txt>
                  <TextToggle title={busiest ? 'Busiest first' : 'Own order'} label={`${busiest ? 'Busiest first' : 'In their own order'}. Change the order`} onPress={() => setBusiest((v) => !v)} />
                </View>
                <ScrollView keyboardShouldPersistTaps="handled" style={{ flex: 1 }} contentContainerStyle={{ gap: 8, paddingBottom: 8 }}>
                  {shown.map((k) => <KitchenCard key={k.id} kitchen={k} on={k.id === cur.id} onPress={() => setChosen(k.id)} />)}
                </ScrollView>
              </Enter>
            )}
            <View style={{ flex: 1, minWidth: 0 }}>
              <FoldHandle folded={folded} onPress={() => fold(!folded)} what="kitchen list" />
              <Detail
                key={cur.id}
                kitchen={cur}
                fallback={fallback}
                people={people}
                groups={groups}
                wide={folded}
                may={may}
                busy={busy}
                onSwitch={(on) => turn(cur, on)}
                onEdit={(part) => router.push(`/more/kitchens/${cur.id}${part ? `?part=${part}` : ''}`)}
                onScreen={() => router.push(`/more/kitchens/screen?id=${cur.id}`)}
                menu={cur.is_default ? [] : [
                  { label: 'Make it the default', glyph: 'cat-star', onPress: () => change(cur, { is_default: true }, `${cur.name} is now the default kitchen`) },
                  { label: 'Delete kitchen', glyph: 'trash', tone: 'danger', onPress: () => setRemoving(cur) },
                ]}
              />
            </View>
          </View>
        )}
      </View>
      <BottomSheet visible={adding !== null} onClose={busy ? () => {} : () => setAdding(null)} title="Add kitchen" footer={<Button title="Add kitchen" disabled={!adding?.trim()} loading={busy} onPress={add} />}>
        <TextField label="Kitchen name" value={adding ?? ''} onChangeText={setAdding} onSubmitEditing={() => adding?.trim() && !busy && add()} placeholder="e.g. Tandoor, Grill" autoCapitalize="words" maxLength={40} autoFocus />
      </BottomSheet>
      <ConfirmSheet visible={!!removing} title={`Delete ${removing?.name ?? ''}?`} text="Its dishes go to the default kitchen. A kitchen that already has past tickets cannot be deleted; pause it instead." confirmLabel="Delete kitchen" destructive busy={busy} onConfirm={remove} onClose={() => setRemoving(null)} />
      {switcher.sheet}
    </Screen>
  );
}
