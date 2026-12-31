import { useState } from 'react';
import { View, useWindowDimensions } from 'react-native';
import { useRouter } from 'expo-router';
import { useTheme } from '../../../src/theme';
import { useAcross } from '../../../src/lib/across';
import { DESK_WIDTH } from '../../../src/lib/desk';
import { dayTime, money, plural } from '../../../src/lib/format';
import { STEPS, doneCount, missing, nextStep, stepNote, stepOf, stepState } from '../../../src/lib/setup';
import { useAskServer } from '../../../src/lib/useAskServer';
import { useSetup } from '../../../src/store/setup';
import { toast } from '../../../src/store/toast';
import { SetupDialog, useSetupData, useWide } from '../../../src/components/SetupPage';
import { InviteCard } from '../../../src/components/InviteCard';
import { Shopfront } from '../../../src/components/Shopfront';
import { Screen } from '../../../src/components/Screen';
import { AppHeader } from '../../../src/components/AppHeader';
import { BottomSheet } from '../../../src/components/BottomSheet';
import { IconTile, ListCard } from '../../../src/components/Kit';
import { ListRow } from '../../../src/components/Rows';
import { Glyph } from '../../../src/components/Glyph';
import { Button } from '../../../src/components/Button';
import { Small, Title, Txt } from '../../../src/components/Txt';

// The page the set-up starts from and comes back to: how far it is, the six steps, practice, the way in
// for the staff, and the day the restaurant opens.
export default function SetupStart() {
  const t = useTheme();
  const router = useRouter();
  const across = useAcross();
  const wide = useWide();
  const counter = useWindowDimensions().width >= DESK_WIDTH; // orders are taken at the counter there; on a phone, in the waiter's app
  const data = useSetupData();
  const save = useSetup((s) => s.save);
  const { server } = useAskServer();
  const [busy, setBusy] = useState(null); // 'open' | 'keep'
  const [asking, setAsking] = useState(false);
  const { restaurant, practice } = data;
  const next = nextStep(data, null);
  const lacks = missing(data);
  const done = doneCount(data);

  const open = async (keep) => {
    setBusy(keep ? 'keep' : 'open');
    try {
      const { cleared } = await save('POST', '/open', { keep });
      setAsking(false);
      toast(cleared ? `Open for business. ${plural(cleared, 'practice order')} cleared.` : 'Open for business', { icon: 'storefront-outline', tone: 'success', duration: 4000 });
    } catch (err) {
      toast(err.message, { icon: 'alert-circle-outline', tone: 'error', duration: 6000 });
    } finally {
      setBusy(null);
    }
  };
  const start = () => (practice.orders ? setAsking(true) : open(false));

  // What to do now, under the shopfront.
  const now = !practice
    ? { title: data.finished_at ? `Open since ${dayTime(data.finished_at).replace(/^(Today|Yesterday)/, (day) => day.toLowerCase())}` : 'Open for business', text: 'Orders count in your reports. Every step below can still be changed.', button: 'Go to the overview', go: () => across('/overview') }
    : next
      ? { title: done ? `Next: ${next.title.toLowerCase()}` : 'Six short steps', text: done ? next.about : 'Do them in any order, and leave out what you do not need yet.', button: done ? 'Continue' : 'Start', go: () => router.push(next.path) }
      : lacks
        ? { title: 'One thing is missing', text: lacks.text, button: `Go to ${stepOf(lacks.step).short.toLowerCase()}`, go: () => router.push(stepOf(lacks.step).path) }
        : { title: 'Ready to open', text: practice.orders ? 'Your practice orders can be cleared, so your first guest gets bill number 1.' : 'From now on every order counts in your reports.', button: 'Open for business', go: start, busy: busy === 'open' && !asking };

  const card = [{ borderRadius: t.radius.hero, backgroundColor: t.c.card, overflow: 'hidden' }, t.lift, t.outline];
  const pad = wide ? 28 : 18;
  const front = (
    <View style={card}>
      <Shopfront name={restaurant.name} sign={practice ? 'Opening soon' : 'Open'} lit={!practice} tall={wide} opens />
      <View style={{ gap: 16, padding: pad }}>
        <View style={{ gap: 4 }}>
          <Title size={20} accessibilityRole="header">{now.title}</Title>
          <Txt color="textSecondary">{now.text}</Txt>
        </View>
        <Button title={now.button} after={practice && !next && !lacks ? undefined : 'arrow-right'} loading={now.busy} onPress={now.go} />
        {practice && next && !lacks ? <Button title="Open for business now" variant="link" loading={busy === 'open' && !asking} onPress={start} style={{ alignSelf: 'center', marginVertical: -6 }} /> : null}
      </View>
    </View>
  );
  const steps = (
    <ListCard style={{ borderRadius: t.radius.hero }}>
      {STEPS.map((step) => {
        const state = stepState(step.key, data);
        return (
          <ListRow
            key={step.key}
            left={
              <View>
                <IconTile glyph={step.glyph} size={44} tone={state === 'done' ? 'successTint' : 'primaryTint'} color={state === 'done' ? 'successText' : 'primary'} />
                {state === 'done' ? (
                  <View style={{ position: 'absolute', right: -4, bottom: -4, width: 20, height: 20, borderRadius: 10, borderWidth: 2, borderColor: t.c.card, alignItems: 'center', justifyContent: 'center', backgroundColor: t.c.success }}>
                    <Glyph name="check" size={10} color="onSolid" stroke={3.4} />
                  </View>
                ) : null}
              </View>
            }
            title={step.title}
            sub={stepNote(step.key, data)}
            subLines={2}
            chevron
            label={`${step.title}${state === 'done' ? ', done' : ''}. ${stepNote(step.key, data)}`}
            onPress={() => router.push(step.path)}
            style={{ paddingHorizontal: wide ? 22 : 18 }}
          />
        );
      })}
    </ListCard>
  );
  const practise = !practice || lacks ? null : (
    <View style={[card, { gap: 14, padding: pad }]}>
      <View style={{ gap: 4 }}>
        <Title size={18} accessibilityRole="header">Practise first</Title>
        <Txt color="textSecondary">
          {counter ? 'Take an order, let the kitchen cook it and take the payment.' : 'Let a waiter take an order on their phone, the chef cook it, and somebody take the payment.'} Nothing counts until you open.
        </Txt>
      </View>
      {practice.orders ? <Small tabular>{plural(practice.orders, 'practice order')} so far{practice.paid ? `, ${money(practice.paid)} paid` : ''}</Small> : null}
      {counter ? <Button title="Take a practice order" variant="secondary" onPress={() => across('/orders/new')} /> : practice.orders ? <Button title="See the orders" variant="secondary" onPress={() => across('/orders')} /> : null}
    </View>
  );
  const note = server?.demo ? <Small center>This is the demo. What you set up here is deleted when it restarts.</Small> : null;

  return (
    <Screen header={<AppHeader title={practice ? 'Set up your restaurant' : 'Your restaurant'} subtitle={`${done} of ${STEPS.length} steps done${practice ? '. Everything is saved, so you can stop at any time.' : ''}`} crumbs={[{ label: 'Overview', href: '/overview' }, { label: 'Set up' }]} />} narrow={!wide}>
      {wide ? (
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 18, paddingTop: 4 }}>
          <View style={{ flex: 1.15, gap: 18 }}>
            {front}
            {practise}
            {note}
          </View>
          <View style={{ flex: 1, gap: 18 }}>
            {steps}
            <InviteCard />
          </View>
        </View>
      ) : (
        <View style={{ gap: 14, paddingTop: 4 }}>
          {front}
          {steps}
          {practise}
          <InviteCard />
          {note}
        </View>
      )}

      <SetupDialog>
        <BottomSheet
          visible={asking}
          onClose={() => (busy ? null : setAsking(false))}
          title={practice?.can_clear ? 'Clear the practice orders?' : 'Open for business?'}
          subtitle={
            !practice ? '' : practice.can_clear
              ? `${plural(practice.orders, 'order')}${practice.paid ? ` with ${money(practice.paid)} paid` : ''}${practice.open ? `, ${practice.open} of them not finished` : ''}. Cleared, they are gone for good and the numbers start at 1 again.`
              : `Your first order is from ${dayTime(practice.first_at)}, so these are kept as real orders.`
          }
          footer={
            <View style={{ gap: 10 }}>
              {practice?.can_clear ? <Button title="Clear them and open" loading={busy === 'open'} disabled={busy === 'keep'} onPress={() => open(false)} /> : null}
              <Button title={practice?.can_clear ? 'They were real: keep them and open' : 'Open for business'} variant={practice?.can_clear ? 'secondary' : 'primary'} loading={busy === 'keep'} disabled={busy === 'open'} onPress={() => open(true)} />
            </View>
          }
        />
      </SetupDialog>
    </Screen>
  );
}
