import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { useLive } from '../../../../src/store/live';
import { useCan } from '../../../../src/store/auth';
import { api } from '../../../../src/lib/api';
import { toast } from '../../../../src/store/toast';
import { plural } from '../../../../src/lib/format';
import { Screen } from '../../../../src/components/Screen';
import { AppHeader } from '../../../../src/components/AppHeader';
import { H, Small, Txt } from '../../../../src/components/Txt';
import { Icon } from '../../../../src/components/Icon';
import { Group } from '../../../../src/components/Card';
import { Chip } from '../../../../src/components/Chip';
import { ListRow } from '../../../../src/components/Rows';
import { Button } from '../../../../src/components/Button';
import { TextField } from '../../../../src/components/TextField';
import { BottomSheet } from '../../../../src/components/BottomSheet';
import { ConfirmSheet } from '../../../../src/components/ConfirmSheet';
import { ListState, Notice } from '../../../../src/components/Feedback';
import { Avatar, IconTile } from '../../../../src/components/Picture';
import { Check } from '../../../../src/components/Lists';
import { ActionSheet, MoreButton } from '../../../../src/components/Forms';

const fail = (err) => toast(err.message, { icon: 'alert-circle-outline', tone: 'error', duration: 5000 });

// More > Kitchens: the kitchens a ticket can be sent to (Main Kitchen, Tandoor, Bar, Dessert).
// Everything about a kitchen is decided here, on the kitchen itself:
//   Dishes   which dishes it cooks (a dish is cooked at one kitchen)
//   Chefs    who works there. A chef's board shows only the tickets of their kitchens, so a
//            kitchen with no chef is cooked by nobody: that is called out.
//   Add a kitchen with the button at the bottom.
export default function Kitchens() {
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

  const mark = (icon, color = 'textSecondary') => (
    <View style={{ width: 48, alignItems: 'center' }}>
      <Icon name={icon} color={color} />
    </View>
  );
  const kitchen = (terminal) => {
    const here = terminal.chefs || [];
    const openDishes = mayDishes ? () => router.push(`/more/kitchens/${terminal.id}`) : undefined;
    const openChefs = mayAssign ? () => setAssign({ terminal, ids: here.map((c) => c.id) }) : undefined;
    return (
      <Group key={terminal.id} inset={78}>
        <ListRow
          left={<IconTile icon="pot-steam-outline" tone={terminal.is_default ? 'primary' : 'neutral'} />}
          title={
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 8 }}>
              <H style={{ flexShrink: 1 }}>{terminal.name}</H>
              {terminal.is_default ? <Chip label="Default" tone="primary" /> : !terminal.active ? <Chip label="Off" /> : null}
            </View>
          }
          sub={terminal.is_default ? 'Cooks every dish not given to another kitchen' : terminal.active ? 'Cooks only the dishes given to it' : 'Switched off'}
          right={<MoreButton label={`Actions for ${terminal.name}`} onPress={() => setMenu(terminal)} />}
          style={{ paddingVertical: 14, paddingRight: 6 }}
        />
        <ListRow
          low
          left={mark('silverware-fork-knife')}
          title={terminal.item_count || !mayDishes ? plural(terminal.item_count, 'dish', 'dishes') : 'Add Dishes'}
          sub={terminal.item_count || !mayDishes ? 'Dishes' : '0 dishes'}
          label={`Dishes of ${terminal.name}: ${plural(terminal.item_count, 'dish', 'dishes')}`}
          chevron={!!openDishes}
          onPress={openDishes}
          style={{ minHeight: 60 }}
        />
        <ListRow
          low
          left={here.length ? mark('chef-hat') : mark('alert-outline', 'warningText')}
          title={
            here.length ? (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 14, rowGap: 6 }}>
                {here.map((chef) => (
                  <View key={chef.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <Avatar name={chef.name} imageId={chef.image_id} role="chef" size={32} />
                    <H>{chef.name}</H>
                  </View>
                ))}
              </View>
            ) : mayAssign ? (
              'Add Chefs'
            ) : (
              'No chef'
            )
          }
          sub={
            here.length ? (
              <Small>Chefs</Small>
            ) : (
              <Txt size={13} weight={600} color="warning">
                Nobody yet: its tickets are seen by no one
              </Txt>
            )
          }
          label={`Chefs of ${terminal.name}: ${here.map((c) => c.name).join(', ') || 'nobody yet'}`}
          chevron={!!openChefs}
          onPress={openChefs}
          style={{ minHeight: 60 }}
        />
      </Group>
    );
  };

  return (
    <Screen narrow header={<AppHeader title="Kitchens" subtitle="Each kitchen, its dishes and its chefs" back />} footer={<Button title="Add Kitchen" icon="plus" onPress={() => setForm({ name: '' })} />}>
      <View style={{ gap: 12 }}>
        {!synced ? (
          <ListState loading rowHeight={180} />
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
