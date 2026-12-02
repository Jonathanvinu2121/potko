import { useState } from 'react';
import { View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useMenuAdmin } from '../../../../src/store/menu';
import { api } from '../../../../src/lib/api';
import { pickSpreadsheet, saveServerFile, XLSX_MIME } from '../../../../src/lib/files';
import { toast } from '../../../../src/store/toast';
import { money, plural } from '../../../../src/lib/format';
import { Screen } from '../../../../src/components/Screen';
import { AppHeader } from '../../../../src/components/AppHeader';
import { Txt, H, Small, Title } from '../../../../src/components/Txt';
import { Icon } from '../../../../src/components/Icon';
import { Card, Group } from '../../../../src/components/Card';
import { Chip } from '../../../../src/components/Chip';
import { Button } from '../../../../src/components/Button';
import { Head, ListRow, Tile } from '../../../../src/components/Rows';
import { Section } from '../../../../src/components/Bits';
import { RadioCard, WordTabs } from '../../../../src/components/Lists';
import { BottomSheet } from '../../../../src/components/BottomSheet';
import { SelectRow } from '../../../../src/components/AreaPicker';
import { Success, Notice, Why } from '../../../../src/components/Feedback';
import { IconTile } from '../../../../src/components/Picture';

// One import for the whole menu, whether it is started from Add Category or from Add Items in a
// category: the combined file has one row per dish with its category in the same row.
const WORDS = {
  title: 'Import Menu',
  many: 'categories and dishes',
  includes: [
    'One row per dish, with its Category ID, Category Name and Category Description',
    'Item Name and Category Name (required); Item ID is made for you if empty, and updates the dish when the file is imported again',
    'Base Price, or Portions and Prices as Half:180|Full:280',
    'Add-ons and Prices as Extra Gravy:30|Extra Paneer:50',
    'Open Price, Tax Mode (Restaurant, Custom or None), Item Status, Display Order',
    'Kitchen Terminals as Main Kitchen|Tandoor, and Suggested Item IDs for Go Well With',
    'Existing categories and kitchens are reused, never duplicated; new ones are created with their dishes',
  ],
};
const STATUS = {
  new: { label: 'New', tone: 'success' },
  update: { label: 'Already on menu', tone: 'warning' },
  error: { label: 'Error', tone: 'error' },
};
const RESULT = { created: 'Created', updated: 'Updated', skipped: 'Skipped', failed: 'Not imported' };

// Import the menu (categories and dishes) from a CSV or Excel file:
// template, choose the file, match the columns if the headings differ, preview every row with
// its problems, choose "create new only" or "update matching", import, summary.
// Nothing on the menu is ever overwritten without that choice.
export default function MenuImport() {
  const router = useRouter();
  const kind = useLocalSearchParams().kind === 'categories' ? 'categories' : 'items';
  const words = WORDS;
  const [step, setStep] = useState('choose'); // choose -> map -> preview -> done
  const [file, setFile] = useState(null); // { name, data }
  const [preview, setPreview] = useState(null);
  const [mapping, setMapping] = useState({});
  const [mode, setMode] = useState('create');
  const [filter, setFilter] = useState('all');
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(null);
  const [picking, setPicking] = useState(null); // the column whose meaning is being chosen

  const fail = (err) => toast(err.message, { icon: 'alert-circle-outline', tone: 'error', duration: 6000 });

  const check = async (picked, chosen) => {
    setBusy('check');
    try {
      const answer = await api('/menu/import/preview', { method: 'POST', body: { kind, filename: picked.name, data: picked.data, mapping: chosen }, timeout: 60000 });
      setPreview(answer);
      if (answer.needs_mapping) {
        setMapping(Object.fromEntries(answer.columns.map((c) => [c.header, c.field])));
        setStep('map');
      } else {
        setMode(answer.counts.update > 0 && answer.counts.new === 0 ? 'update' : 'create');
        setFilter(answer.counts.error > 0 ? 'error' : 'all');
        setStep('preview');
      }
    } catch (err) {
      fail(err);
    } finally {
      setBusy(null);
    }
  };

  const choose = async () => {
    try {
      const picked = await pickSpreadsheet();
      if (!picked) return;
      setFile(picked);
      await check(picked, null);
    } catch (err) {
      fail(err);
    }
  };

  const template = (format) => {
    setBusy(`template-${format}`);
    saveServerFile(`/menu/import/template?kind=${kind}&format=${format}`, `POTKO_Menu_Import_Template.${format}`, format === 'csv' ? 'text/csv' : XLSX_MIME)
      .catch(fail)
      .finally(() => setBusy(null));
  };

  const commit = async () => {
    setBusy('import');
    try {
      setResult(await api(`/menu/import/${preview.id}/commit`, { method: 'POST', body: { mode }, timeout: 120000 }));
      useMenuAdmin.getState().load();
      setStep('done');
    } catch (err) {
      fail(err);
    } finally {
      setBusy(null);
    }
  };

  // ---------- Summary ----------
  // Every number is the server's count of what was saved, never worked out here.
  if (step === 'done' && result) {
    const s = result.summary;
    const dishes = s.items ?? { created: s.created, updated: s.updated, skipped: s.skipped, failed: s.failed };
    const notImported = s.rows_failed ?? s.failed;
    const duplicates = s.duplicates ?? dishes.skipped;
    const clean = notImported === 0;
    const stat = (value, label, tone, names) => <ListRow key={label} low left={<Tile text={String(value)} tone={value ? tone : 'plain'} />} title={label} sub={names?.length ? names.join(', ') : undefined} style={{ minHeight: 60 }} />;
    const created = s.categories_created;
    const reused = s.categories_reused;
    return (
      <Screen
        narrow
        header={<AppHeader title={words.title} back onBack={() => router.back()} />}
        footer={
          <View style={{ flexDirection: 'row', gap: 10 }}>
            {s.failed + s.skipped + s.warnings > 0 ? <Button title="Error Report" icon="tray-arrow-down" variant="secondary" loading={busy === 'report'} onPress={() => { setBusy('report'); saveServerFile(`/menu/import/${result.id}/errors.csv`, 'potko-import-report.csv', 'text/csv').catch(fail).finally(() => setBusy(null)); }} /> : null}
            <Button title="Done" onPress={() => router.back()} style={{ flex: 1 }} />
          </View>
        }
      >
        <Success
          compact
          tone={clean ? 'success' : 'warning'}
          title={clean ? 'Import successful' : 'Import finished with problems'}
          text={[s.filename, s.rows != null ? `${plural(s.rows, 'row')} read` : null, s.mode === 'update' ? 'matching dishes updated' : 'nothing on the menu overwritten'].filter(Boolean).join(' · ')}
        >
          <Group inset={78}>
            {stat(dishes.created, `${dishes.created === 1 ? 'dish' : 'dishes'} imported`, 'soft')}
            {created ? stat(created.length, `new ${created.length === 1 ? 'category' : 'categories'} created`, 'soft', created) : null}
            {reused ? stat(reused.length, `existing ${reused.length === 1 ? 'category' : 'categories'} reused`, 'primary', reused) : null}
            {s.mode === 'update' || dishes.updated > 0 ? stat(dishes.updated, `${dishes.updated === 1 ? 'dish' : 'dishes'} updated`, 'primary') : null}
            {stat(duplicates, `${duplicates === 1 ? 'duplicate' : 'duplicates'} skipped`, 'warning')}
            {stat(notImported, `${notImported === 1 ? 'row' : 'rows'} not imported`, 'error')}
          </Group>
          {s.kitchens?.length ? <Notice tone="primary" icon="pot-steam-outline" title={`${plural(s.kitchens.length, 'kitchen')} added: ${s.kitchens.join(', ')}`} text={`Give ${s.kitchens.length === 1 ? 'it its' : 'them their'} chefs under More › Kitchens.`} /> : null}
          {result.problems.length > 0 ? (
            <Section title="Rows to look at" icon="alert-outline" style={{ paddingTop: 8 }}>
              <Group>
                {result.problems.slice(0, 30).map((p, i) => (
                  <ListRow
                    key={i}
                    title={`Row ${p.rows.join(', ')} · ${p.name || '(no name)'}`}
                    right={<Chip label={RESULT[p.result] ?? 'Warning'} tone={p.result === 'failed' ? 'error' : p.result === 'skipped' ? 'warning' : 'neutral'} />}
                  >
                    {[...p.errors, ...(p.result_message ? [p.result_message] : []), ...p.warnings].map((m, j) => (
                      <Small key={j}>{m}</Small>
                    ))}
                  </ListRow>
                ))}
              </Group>
              {result.problems.length > 30 ? <Small style={{ paddingHorizontal: 8 }}>And {result.problems.length - 30} more in the error report.</Small> : null}
            </Section>
          ) : null}
        </Success>
      </Screen>
    );
  }

  // ---------- Match the columns ----------
  if (step === 'map' && preview) {
    const missing = preview.fields.filter((f) => f.required && !Object.values(mapping).includes(f.key));
    const wordsOf = (f) => `${f.label}${f.required ? ' *' : ''}`;
    const free = preview.fields.filter((f) => !Object.entries(mapping).some(([header, field]) => field === f.key && header !== picking));
    const pick = (field) => {
      setMapping((m) => ({ ...m, [picking]: field }));
      setPicking(null);
    };
    return (
      <Screen
        narrow
        header={<AppHeader title="Match the Columns" subtitle={file?.name} crumb="Columns" back onBack={() => setStep('choose')} />}
        footer={
          <View>
            <Why>{missing.length ? `Still needed: ${missing.map((f) => f.label).join(', ')}` : null}</Why>
            <Button title="Continue" disabled={missing.length > 0} loading={busy === 'check'} onPress={() => check(file, mapping)} />
          </View>
        }
      >
        <View style={{ gap: 12 }}>
          <Notice tone="warning" icon="alert-outline" title="Some headings were not recognised" text="Tell us what each column of your file holds. Columns you do not need can be left as Not used." />
          <Group>
            {preview.columns.map((column) => {
              const field = preview.fields.find((f) => f.key === mapping[column.header]);
              return (
                <View key={column.header} style={{ gap: 8, paddingVertical: 14, paddingHorizontal: 16 }}>
                  <Small>Column “{column.header}”</Small>
                  <SelectRow icon={null} name={field ? wordsOf(field) : 'Not used'} label={`Column ${column.header}: ${field ? field.label : 'not used'}. Change`} onPress={() => setPicking(column.header)} />
                </View>
              );
            })}
          </Group>
        </View>

        <BottomSheet visible={picking !== null} onClose={() => setPicking(null)} title={picking !== null ? `Column “${picking}”` : ''} subtitle="What does this column hold?" flush>
          <View accessibilityRole="radiogroup">
            <ListRow low title="Not used" right={mapping[picking] ? null : <Icon name="check" color="success" />} onPress={() => pick(null)} style={{ paddingHorizontal: 20 }} />
            {free.map((f) => (
              <ListRow key={f.key} low title={wordsOf(f)} right={mapping[picking] === f.key ? <Icon name="check" color="success" /> : null} onPress={() => pick(f.key)} style={{ paddingHorizontal: 20 }} />
            ))}
          </View>
        </BottomSheet>
      </Screen>
    );
  }

  // ---------- Preview ----------
  if (step === 'preview' && preview) {
    const c = preview.counts;
    const rows = preview.records.filter((r) => filter === 'all' || r.status === filter);
    const willCreate = c.new;
    const newCategories = c.new_categories ?? c.categories;
    const errorRows = c.error_rows ?? c.error;
    const willUpdate = mode === 'update' ? c.update : 0;
    return (
      <Screen
        narrow
        header={<AppHeader title="Import Preview" subtitle="Review your data before importing" crumb="Preview" back onBack={() => setStep('choose')} />}
        footer={
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Button title="Back" variant="secondary" disabled={!!busy} onPress={() => setStep('choose')} style={{ paddingHorizontal: 24 }} />
            <Button title={`Import (${willCreate + willUpdate})`} disabled={willCreate + willUpdate === 0} loading={busy === 'import'} onPress={commit} style={{ flex: 1 }} />
          </View>
        }
      >
        <Group>
          <ListRow
            left={<IconTile icon="file-table-outline" tone="success" />}
            title={preview.filename}
            sub={`${[newCategories ? plural(newCategories, 'new category', 'new categories') : null, c.items ? plural(c.items, 'dish', 'dishes') : null].filter(Boolean).join(' and ') || 'Nothing new'} found${preview.sheet && preview.sheet !== 'CSV' ? ` on sheet ${preview.sheet}` : ''}${c.rows ? ` · ${plural(c.rows, 'row')} read` : ''}`}
            sub2={preview.reused?.length ? `${preview.reused.length === 1 ? 'Existing category reused' : 'Existing categories reused'}: ${preview.reused.join(', ')}` : undefined}
          />
        </Group>

        <WordTabs
          options={[
            { value: 'all', label: `All ${preview.records.length}` },
            { value: 'new', label: `New ${c.new}` },
            { value: 'update', label: `Already on menu ${c.update}` },
            { value: 'error', label: `Errors ${c.error}` },
          ]}
          value={filter}
          onChange={setFilter}
          style={{ marginTop: 8 }}
        />
        <View style={{ gap: 12, paddingTop: 10 }}>
          {preview.new_kitchens?.length ? <Notice tone="primary" icon="pot-steam-outline" title={`New ${preview.new_kitchens.length === 1 ? 'kitchen' : 'kitchens'}: ${preview.new_kitchens.join(', ')}`} text={`${preview.new_kitchens.length === 1 ? 'It is added with the import. Give it its' : 'They are added with the import. Give them their'} chefs under More › Kitchens.`} /> : null}
          {errorRows > 0 ? <Notice tone="error" icon="alert-outline" text={`${plural(errorRows, 'row')} cannot be imported and will be left out. Fix ${errorRows === 1 ? 'it' : 'them'} in the file and import again, or continue with the rest.`} /> : null}
          {(preview.orphans || []).map((line) => (
            <Notice key={line} tone="error" icon="alert-outline" text={line} />
          ))}

          {rows.length > 0 ? (
            <Group>
              {rows.slice(0, 80).map((r, i) => (
                <ListRow
                  key={`${r.kind}-${r.rows[0]}-${i}`}
                  top
                  title={r.name || '(no name)'}
                  sub={[
                    `Row ${r.rows.join(', ')}`,
                    ...(r.kind === 'category'
                      ? ['Category', r.code, r.description, r.active === false ? 'Inactive' : null]
                      : [
                          r.category,
                          r.code,
                          r.open_price ? 'Open price' : r.portions ? r.portions.map((p) => `${p.label} ${money(p.price)}`).join(', ') : r.price !== undefined && r.price !== null ? money(r.price) : null,
                          r.addons?.length ? plural(r.addons.length, 'add-on') : null,
                          r.kitchens?.length ? r.kitchens.join(' + ') : null,
                          r.active === false ? 'Inactive' : null,
                          r.go_with?.length ? `Goes well with ${r.go_with.join(', ')}` : null,
                        ]),
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                  right={<Chip label={STATUS[r.status].label} tone={STATUS[r.status].tone} />}
                >
                  {r.errors.map((m) => (
                    <Txt key={m} size={13} weight={600} color="error">
                      {m}
                    </Txt>
                  ))}
                  {r.warnings.map((m) => (
                    <Txt key={m} size={13} weight={600} color="warning">
                      {m}
                    </Txt>
                  ))}
                  {r.status === 'update' && r.changes?.length
                    ? r.changes.map((ch) => (
                        <Small key={ch.field} tabular>
                          {ch.field}: {ch.old || '—'} → <Txt size={13} weight={700}>{ch.new || '—'}</Txt>
                        </Small>
                      ))
                    : r.status === 'update' ? <Small>Same as on the menu now.</Small> : null}
                </ListRow>
              ))}
            </Group>
          ) : null}
          {rows.length > 80 ? <Small center>Showing the first 80 of {rows.length} rows.</Small> : null}

          <View accessibilityRole="radiogroup" style={{ gap: 10, paddingTop: 8 }}>
            <Head title="What to do with rows already on the menu" icon="content-duplicate" />
            <RadioCard title="Create new only" text={`Adds the ${plural(c.new, 'new row')}. The ${plural(c.update, 'row')} already on the menu ${c.update === 1 ? 'is' : 'are'} left exactly as ${c.update === 1 ? 'it is' : 'they are'}.`} selected={mode === 'create'} onPress={() => setMode('create')} />
            <RadioCard title="Update matching records" text={`Adds the ${plural(c.new, 'new row')} and changes the ${plural(c.update, 'matching row')} to what the file says (shown above as old → new). Matching is by Item ID, or by name within the category.`} selected={mode === 'update'} onPress={() => setMode('update')} disabled={c.update === 0} />
          </View>
        </View>
      </Screen>
    );
  }

  // ---------- Choose a file ----------
  return (
    <Screen narrow header={<AppHeader title={words.title} subtitle={`Add many ${words.many} at once from a file`} back />} footer={<Button title="Choose File" icon="tray-arrow-up" loading={busy === 'check'} onPress={choose} />}>
      <View style={{ gap: 12 }}>
        <Card style={{ alignItems: 'center', paddingVertical: 28, paddingHorizontal: 24 }}>
          <IconTile icon="tray-arrow-up" tone="primary" size={72} />
          <Title center style={{ paddingTop: 16 }}>
            Tap “Choose File” to select your file
          </Title>
          <Small center style={{ paddingTop: 6 }}>
            Supports .xlsx and .csv, up to 5 MB and 2,000 rows
          </Small>
        </Card>

        <Card>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
            <IconTile icon="file-download-outline" tone="success" />
            <View style={{ flex: 1 }}>
              <H>Download Template</H>
              <Small>The menu file: the right headings, sample rows, and a Read Me sheet</Small>
            </View>
          </View>
          <View style={{ flexDirection: 'row', gap: 10, paddingTop: 14 }}>
            <Button title="Excel (.xlsx)" icon="tray-arrow-down" variant="secondary" small loading={busy === 'template-xlsx'} onPress={() => template('xlsx')} style={{ flex: 1 }} />
            <Button title="CSV" icon="tray-arrow-down" variant="secondary" small loading={busy === 'template-csv'} onPress={() => template('csv')} style={{ flex: 1 }} />
          </View>
        </Card>

        <Section title="File Format Includes" icon="table-large" style={{ paddingTop: 8 }}>
          <Card style={{ gap: 10 }}>
            {words.includes.map((line) => (
              <View key={line} style={{ flexDirection: 'row', gap: 10 }}>
                <Icon name="check" size={20} color="success" />
                <Txt style={{ flex: 1 }}>{line}</Txt>
              </View>
            ))}
          </Card>
        </Section>
        <Notice text="Every row is checked first and shown to you. Rows with a problem are left out and listed with the reason; nothing already on the menu changes unless you choose to update it." />
      </View>
    </Screen>
  );
}
