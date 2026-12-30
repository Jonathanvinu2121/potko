import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { api } from '../../../../src/lib/api';
import { describe, when } from '../../../../src/lib/audit';
import { ROLE_LABEL, personLine } from '../../../../src/lib/roles';
import { SettingsScreen } from '../../../../src/components/SettingsScreen';
import { useDesk } from '../../../../src/lib/desk';
import { Txt, Small } from '../../../../src/components/Txt';
import { Group } from '../../../../src/components/Card';
import { ListRow } from '../../../../src/components/Rows';
import { Button } from '../../../../src/components/Button';
import { WordTabs } from '../../../../src/components/Lists';
import { ListState } from '../../../../src/components/Feedback';

const FILTERS = [
  { key: 'all', label: 'Everything' },
  { key: 'order', label: 'Orders & payments' },
  { key: 'user', label: 'Staff & sign-ins' },
  { key: 'menu_item', label: 'Menu' },
  { key: 'table', label: 'Tables' },
  { key: 'restaurant', label: 'Settings' },
];

// Settings > Account & Security > Audit Log: who did what, and when. Records are written by the
// server and can never be changed or deleted.
export default function AuditLog() {
  const desk = useDesk(); // there the log is in the list of settings itself
  const [entity, setEntity] = useState('all');
  const [entries, setEntries] = useState(null);
  const [error, setError] = useState(null);
  const [more, setMore] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = (before) => {
    setBusy(true);
    setError(null);
    return api(`/audit?${entity === 'all' ? '' : `entity=${entity}&`}${before ? `before=${before}` : ''}`)
      .then((data) => {
        setEntries((old) => (before ? [...(old ?? []), ...data.entries] : data.entries));
        setMore(data.entries.length === 100);
      })
      .catch((err) => setError(err.message))
      .finally(() => setBusy(false));
  };
  useEffect(() => {
    setEntries(null);
    load();
  }, [entity]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <SettingsScreen title="Audit Log" subtitle="Who did what, and when" above={desk ? undefined : [{ label: 'Security', href: '/more/settings/security' }]}>
      <WordTabs options={FILTERS.map((f) => ({ value: f.key, label: f.label }))} value={entity} onChange={setEntity} />
      <View style={{ gap: 12, paddingTop: 10 }}>
        {!entries ? (
          <ListState loading={!error} error={error} onRetry={() => load()} rows={6} rowHeight={64} />
        ) : entries.length === 0 ? (
          <ListState empty art="slip" title="Nothing recorded here yet" text="Actions appear as soon as they happen." />
        ) : (
          <Group>
            {entries.map((entry) => {
              const title = describe(entry);
              return (
                <ListRow
                  key={entry.id}
                  low
                  title={<Txt weight={600}>{title}</Txt>}
                  sub={
                    <Small tabular>
                      {personLine(entry.user_name, ROLE_LABEL[entry.user_role] ?? entry.user_role) ?? 'System'} · {when(entry.at)}
                      {entry.refs?.order_id ? ` · order ref ${entry.refs.order_id}` : ''}
                    </Small>
                  }
                  sub2={entry.reason && !title.includes(entry.reason) ? `Reason: ${entry.reason}` : undefined}
                  style={{ paddingVertical: 14 }}
                />
              );
            })}
          </Group>
        )}
        {entries && more ? <Button title="Show Older" variant="secondary" small loading={busy} onPress={() => load(entries[entries.length - 1].id)} /> : null}
      </View>
    </SettingsScreen>
  );
}
