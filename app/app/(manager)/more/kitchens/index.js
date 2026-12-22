import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useTheme } from '../../../../src/theme';
import { useLive } from '../../../../src/store/live';
import { useCan } from '../../../../src/store/auth';
import { api } from '../../../../src/lib/api';
import { toast } from '../../../../src/store/toast';
import { plural } from '../../../../src/lib/format';
import { Screen } from '../../../../src/components/Screen';
import { AppHeader } from '../../../../src/components/AppHeader';
import { Txt } from '../../../../src/components/Txt';
import { Glyph } from '../../../../src/components/Glyph';
import { ArrowDot, IconTile as Tile } from '../../../../src/components/Kit';
import { Button } from '../../../../src/components/Button';
import { TextField } from '../../../../src/components/TextField';
import { BottomSheet } from '../../../../src/components/BottomSheet';
import { ConfirmSheet } from '../../../../src/components/ConfirmSheet';
import { ListState, Notice } from '../../../../src/components/Feedback';
import { Avatar } from '../../../../src/components/Picture';
import { Check } from '../../../../src/components/Lists';
import { ActionSheet, MoreButton } from '../../../../src/components/Forms';

const fail = (err) => toast(err.message, { icon: 'alert-circle-outline', tone: 'error', duration: 5000 });

// A kitchen's drawing (board M10): the pot for the main kitchen, a glass for the bar, a cake for
// desserts, a chef's hat for any other.
const kitchenGlyph = (k) =>
  k.is_default || /kitchen/i.test(k.name) ? 'kitchen' : /bar|drink|bev|juice|coffee|chai|tea\b|mocktail|cocktail/i.test(k.name) ? 'glass' : /dessert|sweet|bake|cake|pastry|ice ?cream/i.test(k.name) ? 'cake' : 'chef-hat';

// More > Kitchens (board M10): the kitchens a ticket can be sent to (Main Kitchen, Tandoor, Bar, Dessert).
// Everything about a kitchen is decided here, on the kitchen itself:
//   Dishes   which dishes it cooks (a dish is cooked at one kitchen)
//   Chefs    who works there. A chef's board shows only the tickets of their kitchens, so a
//            kitchen with no chef is cooked by nobody: that is called out.
//   Add a kitchen with the button at the bottom.
export default function Kitchens() {
  const t = useTheme();
  const router = useRouter();
  const mayDishes = useCan('menu.manage');
  const terminals = useLive((s) => s.terminals);
  const synced = useLive((s) => s.synced);
  const mayAssign = useCan('staff.manage');
  const [chefs, setChefs] = useState(null); // every chef of the restaurant; null until loaded
  const [form, setForm] = useState(null); // { id?, name } while the name sheet is open
  const [assign, setAssign] = useState(null); // { terminal, ids } while choosing chefs
  const [menu, setMenu] = useState(null);
  const [removing, setRemoving] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!mayAssign) return;
    api('/users')
      .then((r) => setChefs(r.users.filter((u) => u.role === 'chef' && u.active)))
      .catch(() => setChefs([]));
  }, [mayAssign]);

  const refresh = () => useLive.getState().syncFloor();
  const save = async () => {
    setBusy(true);
    try {
      if (form.id) await api(`/terminals/${form.id}`, { method: 'PATCH', body: { name: form.name } });
      else await api('/terminals', { method: 'POST', body: { name: form.name } });
      toast(form.id ? 'Kitchen renamed' : `${form.name.trim()} added. Give it dishes and a chef next.`, { tone: 'success', duration: 4000 });
      setForm(null);
      await refresh();
    } catch (err) {
      fail(err);
    } finally {
      setBusy(false);
    }
  };
  const saveChefs = async () => {
    setBusy(true);
    try {
      await api(`/terminals/${assign.terminal.id}/chefs`, { method: 'PUT', body: { userIds: assign.ids } });
      toast(`${plural(assign.ids.length, 'chef')} at ${assign.terminal.name}`, { tone: 'success' });
      setAssign(null);
      await refresh();
    } catch (err) {
      fail(err);
    } finally {
      setBusy(false);
    }
  };
  const change = (terminal, body, message) =>
    api(`/terminals/${terminal.id}`, { method: 'PATCH', body })
      .then(() => { toast(message, { tone: 'success' }); return refresh(); })
      .catch(fail);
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
  const otherTerminals = (chef, terminal) => terminals.filter((k) => k.id !== terminal.id && (k.chefs || []).some((c) => c.id === chef.id)).map((k) => k.name);

  // One row under a kitchen: its drawing in the margin, a line and what it is, and the arrow.
  const line = ({ glyph, color = 'textSecondary', title, sub, label, onPress }) => (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={label}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 52, paddingVertical: 2, paddingLeft: 68, paddingRight: 14, borderTopWidth: 1, borderTopColor: t.c.line, backgroundColor: pressed ? t.c.pressed : 'transparent' })}
    >
      <View style={{ position: 'absolute', left: 25, top: 0, bottom: 0, justifyContent: 'center' }}>
        <Glyph name={glyph} size={18} color={color} />
      </View>
      <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
        {title}
        {sub}
      </View>
      {onPress ? <ArrowDot /> : null}
    </Pressable>
  );
  const small = (words, color = 'textSecondary', weight = 500) => (
    <Txt size={12} weight={weight} color={color}>
      {words}
    </Txt>
  );
  const kitchen = (terminal) => {
    const here = terminal.chefs || [];
    const openDishes = mayDishes ? () => router.push(`/more/kitchens/${terminal.id}`) : undefined;
    const openChefs = mayAssign ? () => setAssign({ terminal, ids: here.map((c) => c.id) }) : undefined;
    const lit = terminal.active || terminal.is_default;
    const dishes = terminal.item_count || !mayDishes;
    return (
      <View key={terminal.id} style={[{ borderRadius: t.radius.list, backgroundColor: t.c.card, overflow: 'hidden' }, t.lift, t.outline]}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingLeft: 15, paddingRight: 6 }}>
          <Tile glyph={kitchenGlyph(terminal)} glyphSize={19} size={40} radius={11} tone={lit ? 'primaryTint' : 'fill'} color={lit ? 'primary' : 'textSecondary'} />
          <View style={{ flex: 1, minWidth: 0, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 8, rowGap: 4 }}>
            <Txt size={15} weight={600} color={lit ? 'text' : 'textSecondary'} style={{ flexShrink: 1 }}>
              {terminal.name}
            </Txt>
            {terminal.is_default || !terminal.active ? (
              <View style={{ height: 20, paddingHorizontal: 8, borderRadius: t.radius.pill, justifyContent: 'center', backgroundColor: terminal.is_default ? t.c.primaryTint : t.c.fill }}>
                <Txt size={11} weight={600} color={terminal.is_default ? 'link' : 'textSecondary'}>
                  {terminal.is_default ? 'Default' : 'Off'}
                </Txt>
              </View>
            ) : null}
          </View>
          <MoreButton label={`Actions for ${terminal.name}`} onPress={() => setMenu(terminal)} />
        </View>
        {line({
          glyph: 'cutlery',
          title: (
            <Txt size={14} weight={600} tabular>
              {dishes ? plural(terminal.item_count, 'dish', 'dishes') : 'Add dishes'}
            </Txt>
          ),
          sub: small(dishes ? 'Dishes' : '0 dishes'),
          label: `Dishes of ${terminal.name}: ${plural(terminal.item_count, 'dish', 'dishes')}`,
          onPress: openDishes,
        })}
        {line({
          glyph: here.length ? 'chef-hat' : 'alert',
          color: here.length ? 'textSecondary' : 'warningText',
          title: here.length ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <View style={{ flexDirection: 'row', paddingLeft: 6 }}>
                {here.slice(0, 4).map((chef) => (
                  <View key={chef.id} style={{ marginLeft: -6, borderRadius: 15, borderWidth: 2, borderColor: t.c.card }}>
                    <Avatar name={chef.name} imageId={chef.image_id} role="chef" size={26} />
                  </View>
                ))}
              </View>
              <Txt size={14} weight={600} numberOfLines={1} style={{ flexShrink: 1 }}>
                {here.map((c) => c.name).join(', ')}
              </Txt>
            </View>
          ) : (
            <Txt size={14} weight={600}>
              {mayAssign ? 'Add chefs' : 'No chef'}
            </Txt>
          ),
          sub: here.length ? small('Chefs') : small('Nobody yet: its tickets are seen by no one', 'warningText', 600),
          label: `Chefs of ${terminal.name}: ${here.map((c) => c.name).join(', ') || 'nobody yet'}`,
          onPress: openChefs,
        })}
      </View>
    );
  };

  return (
    <Screen narrow header={<AppHeader title="Kitchens" back />} footer={<Button title="Add kitchen" icon="plus" onPress={() => setForm({ name: '' })} />}>
      <View style={{ gap: 14 }}>
        {!synced ? (
          <ListState loading rowHeight={172} />
        ) : terminals.length === 0 ? (
          <ListState empty art="pot" title="No kitchen yet" text="Add the first one. Every dish is sent to a kitchen, and chefs see the tickets of theirs." />
        ) : (
          terminals.map(kitchen)
        )}
      </View>

      <BottomSheet visible={!!form} onClose={busy ? () => {} : () => setForm(null)} title={form?.id ? 'Rename Kitchen' : 'Add Kitchen'} footer={<Button title={form?.id ? 'Save' : 'Add Kitchen'} disabled={!form?.name?.trim()} loading={busy} onPress={save} />}>
        <TextField label="Kitchen Name" icon="pot-steam-outline" value={form?.name ?? ''} onChangeText={(name) => setForm((f) => ({ ...f, name }))} placeholder="e.g. Tandoor, Grill" autoCapitalize="words" maxLength={40} />
      </BottomSheet>

      <BottomSheet
        visible={!!assign}
        onClose={busy ? () => {} : () => setAssign(null)}
        title={assign ? `Chefs at ${assign.terminal.name}` : ''}
        subtitle={chefs?.length ? 'They see this kitchen’s tickets and dishes.' : undefined}
        flush
        footer={<Button title={assign ? `Save · ${plural(assign.ids.length, 'chef')}` : 'Save'} disabled={!chefs?.length} loading={busy} onPress={saveChefs} />}
      >
        {chefs === null ? (
          <View style={{ paddingHorizontal: 20 }}>
            <ListState loading rows={2} />
          </View>
        ) : chefs.length === 0 ? (
          <Notice icon="account-group-outline" text="There is no chef yet. Add one under More, Staff, then assign them here." style={{ marginHorizontal: 20, marginTop: 6 }} />
        ) : (
          <View>
            {chefs.map((chef) => {
              const others = assign ? otherTerminals(chef, assign.terminal) : [];
              return (
                <Check
                  key={chef.id}
                  left={<Avatar name={chef.name} imageId={chef.image_id} role="chef" size={40} />}
                  label={chef.name}
                  sub={others.length ? `Also at ${others.join(', ')}` : 'No other kitchen'}
                  checked={!!assign?.ids.includes(chef.id)}
                  onChange={(on) => setAssign((a) => ({ ...a, ids: on ? [...a.ids, chef.id] : a.ids.filter((x) => x !== chef.id) }))}
                />
              );
            })}
          </View>
        )}
      </BottomSheet>

      <ActionSheet
        visible={!!menu}
        title={menu?.name}
        onClose={() => setMenu(null)}
        actions={menu ? [
          { icon: 'pencil-outline', title: 'Rename', onPress: () => setForm({ id: menu.id, name: menu.name }) },
          menu.is_default ? null : { icon: 'star-outline', title: 'Make Default', subtitle: 'Dishes without their own kitchen will come here', onPress: () => change(menu, { is_default: true }, `${menu.name} is now the default kitchen`) },
          menu.is_default ? null : { icon: menu.active ? 'eye-off-outline' : 'eye-outline', title: menu.active ? 'Switch Off' : 'Switch On', subtitle: menu.active ? 'Its dishes go to the default kitchen meanwhile' : undefined, onPress: () => change(menu, { active: !menu.active }, menu.active ? `${menu.name} switched off` : `${menu.name} switched on`) },
          menu.is_default ? null : { icon: 'trash-can-outline', title: 'Delete', destructive: true, onPress: () => setRemoving(menu) },
        ] : []}
      />
      <ConfirmSheet
        visible={!!removing}
        title={`Delete ${removing?.name ?? ''}?`}
        text="Its dishes go to the default kitchen. A kitchen that already has past tickets cannot be deleted; switch it off instead."
        confirmLabel="Delete Kitchen"
        destructive
        busy={busy}
        onConfirm={remove}
        onClose={() => setRemoving(null)}
      />
    </Screen>
  );
}
