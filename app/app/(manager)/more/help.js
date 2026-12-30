import { useState } from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { useTheme } from '../../../src/theme';
import { Press, Enter } from '../../../src/theme/motion';
import { useAuth } from '../../../src/store/auth';
import { useDesk } from '../../../src/lib/desk';
import { Screen } from '../../../src/components/Screen';
import { AppHeader } from '../../../src/components/AppHeader';
import { Txt } from '../../../src/components/Txt';
import { Glyph } from '../../../src/components/Glyph';
import { IconTile } from '../../../src/components/Kit';
import { Button } from '../../../src/components/Button';

// Help: how the everyday jobs are done, each with a button to the page where it happens. A job is
// shown to the people who may do it. (needs: any one of these permissions)
const JOBS = [
  { glyph: 'tables', title: 'See what is happening at a table', needs: [], go: ['/orders', 'Open tables'], desk: 'Open Orders', steps: ['Open Tables. The colour of a table says if it is free, occupied, ready to serve or waiting for its bill.', 'Tap a busy table to open its order.', 'Hold a table to split it, join it with others or move its order.'] },
  { glyph: 'payments', title: 'Take a payment', needs: ['payments.collect'], go: ['/payments', 'Open Payments'], steps: ['A bill joins the queue when a waiter asks for it.', 'Open the bill, check the dishes and give a discount if there is one.', 'Choose cash, card or UPI, or split the bill between people.'] },
  { glyph: 'tag', title: 'Approve a discount or a cancelled dish', needs: ['approvals.decide'], go: ['/payments/approvals', 'Open Approvals'], steps: ['Requests from waiters wait under Approvals, with who asked and why.', 'Approve with your Manager PIN, or decline and say why.', 'The waiter is told at once.'] },
  { glyph: 'ban', title: 'Mark a dish as sold out', needs: ['menu.manage'], go: ['/more/menu', 'Open Menu'], steps: ['Open Menu and find the dish.', 'Turn its switch off. Waiters see it as unavailable straight away.', 'Turn it on again when the kitchen can make it.'] },
  { glyph: 'users', title: 'Add a waiter, chef or cashier', needs: ['staff.manage'], go: ['/more/staff', 'Open Staff'], steps: ['Open Staff and choose Add staff.', 'Pick a role and the tables or kitchen they work in.', 'Give them their Staff ID. They choose a password the first time they sign in.'] },
  { glyph: 'kitchen', title: 'Set up a kitchen screen', needs: ['tables.manage', 'menu.manage', 'staff.manage'], go: ['/more/kitchens', 'Open Kitchens'], steps: ['Name the kitchen and choose the categories it cooks.', 'Sign in on the kitchen’s tablet or TV as one of its chefs.', 'Choose Kitchen TV from the account menu for the large view.'] },
  { glyph: 'bars', title: 'Read the day’s sales', needs: ['reports.view'], go: ['/more/reports', 'Open Reports'], steps: ['Open Reports and choose the days.', 'Sales counts paid bills only. An open table is not in it yet.', 'Export saves the numbers as a file for a spreadsheet.'] },
];

export default function Help() {
  const t = useTheme();
  const router = useRouter();
  const desk = useDesk();
  const permissions = useAuth((s) => s.user?.permissions) ?? {};
  const [open, setOpen] = useState(null);
  const jobs = JOBS.filter((j) => !j.needs.length || j.needs.some((p) => permissions[p]));
  return (
    <Screen narrow header={<AppHeader title="Help" subtitle="How the everyday jobs are done" />}>
      <View style={[{ borderRadius: t.radius.card, backgroundColor: t.c.card, overflow: 'hidden' }, t.lift, t.outline]}>
        {jobs.map((job, i) => {
          const on = open === job.title;
          return (
            <View key={job.title} style={{ borderTopWidth: i ? t.hair : 0, borderTopColor: t.c.line }}>
              <Press scale={0.99} onPress={() => setOpen(on ? null : job.title)} accessibilityRole="button" accessibilityState={{ expanded: on }} style={({ hovered, pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16, backgroundColor: hovered || pressed ? t.c.background : 'transparent' })}>
                <IconTile glyph={job.glyph} glyphSize={20} size={44} radius={12} />
                <Txt size={16} weight={600} style={{ flex: 1 }}>
                  {job.title}
                </Txt>
                <Glyph name={on ? 'chevron-up' : 'chevron-down'} size={16} color="textSecondary" />
              </Press>
              {on ? (
                <Enter from="below" style={{ gap: 10, paddingLeft: 74, paddingRight: 16, paddingTop: 8, paddingBottom: 18 }}>
                  {job.steps.map((step, n) => (
                    <View key={step} style={{ flexDirection: 'row', gap: 10 }}>
                      <Txt size={14} weight={600} color="link" tabular style={{ width: 16 }}>
                        {n + 1}
                      </Txt>
                      <Txt size={14} weight={500} color="textMid" style={{ flex: 1 }}>
                        {desk ? step.replace('Open Tables.', 'Open Orders.') : step}
                      </Txt>
                    </View>
                  ))}
                  <Button title={desk && job.desk ? job.desk : job.go[1]} variant="secondary" small onPress={() => router.navigate(job.go[0])} style={{ alignSelf: 'flex-start', marginTop: 4 }} />
                </Enter>
              ) : null}
            </View>
          );
        })}
      </View>
    </Screen>
  );
}
