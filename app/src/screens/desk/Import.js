// Importing the menu on a desktop: the four steps at the left, the step itself at the right. The file
// can be dropped on the page; every row it holds is shown in a table with what will happen to it.
// What each step does is in lib/useMenuImport, which the phone's page uses too.
import { useEffect, useRef, useState } from 'react';
import { Platform, ScrollView, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useTheme } from '../../theme';
import { useLeave } from '../../lib/desk';
import { plural } from '../../lib/format';
import { INCLUDES, RESULT, ROW_STATUS, foundWords, importTotals, rowPrice, useMenuImport } from '../../lib/useMenuImport';
import { Screen } from '../../components/Screen';
import { AppHeader } from '../../components/AppHeader';
import { Txt } from '../../components/Txt';
import { Glyph } from '../../components/Glyph';
import { DeskButton, DeskTable, DropButton, Groove, PeachTile, Pill, TabText, Two } from '../../components/Desk';
import { Lead, PickCard, StepWords } from '../../components/DeskForm';
import { Numbers } from '../../components/DeskCharts';

const STEPS = ['choose', 'map', 'preview', 'done'];

export function DeskImport({ kind }) {
  const t = useTheme();
  const router = useRouter();
  const job = useMenuImport(kind);
  const leave = useLeave('/more/menu');
  const { step, preview, result, busy } = job;
  const at = STEPS.indexOf(step);
  const totals = result ? importTotals(result) : null;
  const notes = {
    choose: job.file?.name ?? 'Excel or CSV',
    map: preview?.needs_mapping ? plural(preview.columns.length, 'column') : at > 1 ? 'All recognised' : 'Only if needed',
    preview: preview?.counts ? `${plural(preview.records.length, 'record')} found` : 'Nothing is saved yet',
    done: totals ? `${plural(totals.dishes.created, 'dish', 'dishes')} added` : 'What was saved',
  };
  const names = { choose: 'Choose the file', map: 'Match the columns', preview: 'Check the rows', done: 'Result' };
  const foot = {
    map: { back: true, why: job.missing.length ? `Still needed: ${job.missing.map((f) => f.label).join(', ')}` : null, main: <DeskButton variant="primary" after="chevron-right" title="Continue" disabled={job.missing.length > 0} busy={busy === 'check'} onPress={job.matched} /> },
    preview: { back: true, main: <DeskButton variant="primary" glyph="check" title={`Import ${job.willImport}`} label={`Import ${plural(job.willImport, 'record')}`} disabled={job.willImport === 0} busy={busy === 'import'} onPress={job.commit} /> },
    done: {
      main: (
        <>
          {totals?.hasReport ? <DeskButton glyph="download" title="Error report" busy={busy === 'report'} onPress={job.report} /> : null}
          <DeskButton title="Import another file" onPress={() => job.setStep('choose')} />
          <DeskButton variant="primary" title="Open the menu" onPress={() => router.replace('/more/menu')} />
        </>
      ),
    },
  }[step];

  return (
    <Screen
      fixed
      header={
        <AppHeader
          title="Import menu"
          onBack={leave}
          quietBack
          lead={<Lead glyph="upload" onBack={leave} />}
          right={step === 'done' ? null : <DeskButton glyph="close" title="Cancel" onPress={leave} />}
        />
      }
    >
      <View style={{ flex: 1, minHeight: 0, flexDirection: 'row', gap: 20 }}>
        <View role="list" aria-label="Steps" style={[{ width: 270, alignSelf: 'flex-start', gap: 2, padding: 8, borderRadius: 16, backgroundColor: t.c.card, borderWidth: 1, borderColor: t.c.cardLine }, t.outline]}>
          {STEPS.map((key, i) => (
            <View key={key} role="listitem" aria-current={i === at ? 'step' : undefined} style={{ minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: 11, paddingHorizontal: 10, borderRadius: 11, backgroundColor: i === at ? t.c.primaryWash : 'transparent', opacity: i > at ? 0.7 : 1 }}>
              <StepWords n={i + 1} title={names[key]} note={notes[key]} on={i === at} done={i < at} />
            </View>
          ))}
        </View>
        <View style={[{ flex: 1, minWidth: 0, borderRadius: t.radius.card, backgroundColor: t.c.card, overflow: 'hidden' }, t.lift, t.outline]}>
          <ScrollView key={step} style={{ flex: 1 }} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: 26, paddingVertical: 24, gap: 20 }}>
            {step === 'map' ? <Match job={job} /> : step === 'preview' ? <Rows job={job} /> : step === 'done' && result ? <Done result={result} totals={totals} /> : <Choose job={job} />}
          </ScrollView>
          {foot ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginHorizontal: 26, paddingVertical: 16, borderTopWidth: 1, borderTopColor: t.c.line }}>
              <Txt size={13} weight={600} color={foot.why ? 'errorText' : 'textSecondary'} tabular accessibilityLiveRegion="polite" style={{ flex: 1 }}>
                {foot.why ?? `Step ${at + 1} of ${STEPS.length}`}
              </Txt>
              {foot.back ? <DeskButton glyph="chevron-left" title="Another file" disabled={!!busy} onPress={() => job.setStep('choose')} /> : null}
              {foot.main}
            </View>
          ) : null}
        </View>
      </View>
    </Screen>
  );
}

const Heading = ({ title, sub }) => (
  <View style={{ gap: 4 }}>
    <Txt size={20} weight={600} accessibilityRole="header">{title}</Txt>
    {sub ? <Txt size={14} weight={500} color="textSecondary">{sub}</Txt> : null}
  </View>
);

// A line about the file as a whole: what is wrong, or what comes with it.
function Note({ tone, glyph, title, text }) {
  const t = useTheme();
  const [bg, ink] = { error: ['errorTint', 'errorText'], warning: ['warningTint', 'warningText'], good: ['successTint', 'successText'] }[tone] ?? ['primaryWash', 'orangeInk'];
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingHorizontal: 16, borderRadius: 14, backgroundColor: t.c[bg] }}>
      <Glyph name={glyph ?? 'alert'} size={18} color={ink} />
      <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
        <Txt size={14} weight={600} color={ink}>{title}</Txt>
        {text ? <Txt size={13} weight={500} color={ink}>{text}</Txt> : null}
      </View>
    </View>
  );
}

// ---- 1: the file ----

// The place a file is dropped on. React Native has no such events, so the browser's own are used.
function useDrop(onFile) {
  const ref = useRef(null);
  const [over, setOver] = useState(false);
  const take = useRef(onFile);
  take.current = onFile;
  useEffect(() => {
    const node = ref.current;
    if (Platform.OS !== 'web' || !node?.addEventListener) return undefined;
    const on = (e) => { e.preventDefault(); setOver(true); };
    const off = (e) => { if (!node.contains(e.relatedTarget)) setOver(false); };
    const drop = (e) => {
      e.preventDefault();
      setOver(false);
      const file = e.dataTransfer?.files?.[0];
      if (file) take.current(file);
    };
    // A file let go beside the place would open in the browser and lose the page.
    const stop = (e) => e.preventDefault();
    node.addEventListener('dragenter', on);
    node.addEventListener('dragover', on);
    node.addEventListener('dragleave', off);
    node.addEventListener('drop', drop);
    window.addEventListener('dragover', stop);
    window.addEventListener('drop', stop);
    return () => {
      node.removeEventListener('dragenter', on);
      node.removeEventListener('dragover', on);
      node.removeEventListener('dragleave', off);
      node.removeEventListener('drop', drop);
      window.removeEventListener('dragover', stop);
      window.removeEventListener('drop', stop);
    };
  }, []);
  return [ref, over];
}

function Choose({ job }) {
  const t = useTheme();
  const [ref, over] = useDrop(job.drop);
  const box = [{ flex: 1, minWidth: 0, gap: 14, padding: 18, borderRadius: 18, borderWidth: 1, borderColor: t.c.cardLine }, t.outline];
  return (
    <>
      <Heading title="Choose the file" sub="Add many categories and dishes at once. Every row is checked and shown to you before anything is saved." />
      <View ref={ref} collapsable={false} style={{ alignItems: 'center', gap: 14, paddingVertical: 36, paddingHorizontal: 24, borderRadius: 20, borderWidth: 1.5, borderStyle: 'dashed', borderColor: over ? t.c.primary : t.c.chair, backgroundColor: over ? t.c.primaryWash : t.c.background }}>
        <PeachTile glyph="upload" size={56} radius={16} mark={26} />
        <View style={{ alignItems: 'center', gap: 4 }}>
          <Txt size={16} weight={600}>{over ? 'Let go to read the file' : Platform.OS === 'web' ? 'Drop your file here' : 'Choose your file'}</Txt>
          <Txt size={13} weight={500} color="textSecondary">Excel (.xlsx) or CSV, up to 5 MB and 2,000 rows</Txt>
        </View>
        <DeskButton variant="primary" title={job.busy === 'check' ? 'Reading the file…' : 'Choose file'} busy={job.busy === 'check'} onPress={job.choose} />
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 20 }}>
        <View style={box}>
          <View style={{ gap: 2 }}>
            <Txt size={15} weight={600} accessibilityRole="header">Start from the template</Txt>
            <Txt size={13} weight={500} color="textSecondary">It has the right headings, a few sample rows and a Read Me sheet.</Txt>
          </View>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <DeskButton glyph="download" title="Excel (.xlsx)" busy={job.busy === 'template-xlsx'} onPress={() => job.template('xlsx')} />
            <DeskButton glyph="download" title="CSV" busy={job.busy === 'template-csv'} onPress={() => job.template('csv')} />
          </View>
        </View>
        <View style={[box, { flex: 1.5 }]}>
          <Txt size={15} weight={600} accessibilityRole="header">What the file can hold</Txt>
          <View style={{ gap: 9 }}>
            {INCLUDES.map((line) => (
              <View key={line} style={{ flexDirection: 'row', gap: 10 }}>
                <View style={{ height: 19, justifyContent: 'center' }}>
                  <Glyph name="check" size={14} color="successText" />
                </View>
                <Txt size={13} weight={500} color="textMid" style={{ flex: 1 }}>{line}</Txt>
              </View>
            ))}
          </View>
        </View>
      </View>
    </>
  );
}

// ---- 2: what each column holds ----

function Match({ job }) {
  const { preview, mapping } = job;
  const words = (f) => `${f.label}${f.required ? ' *' : ''}`;
  return (
    <>
      <Heading title="Match the columns" sub="Some headings were not recognised. Say what each column holds; those you do not need stay Not used." />
      <DeskTable
        label="Columns"
        rows={preview.columns}
        keyOf={(c) => c.header}
        columns={[
          { key: 'header', title: `In ${job.file?.name ?? 'your file'}`, cell: (c) => <Txt size={14} weight={600} numberOfLines={2}>{c.header}</Txt> },
          {
            key: 'field',
            title: 'Holds',
            cell: (c) => (
              <DropButton
                label={`Column ${c.header}`}
                value={mapping[c.header] ?? null}
                options={[{ value: null, label: 'Not used' }, ...job.fieldsFor(c.header).map((f) => ({ value: f.key, label: words(f) }))]}
                onChange={(field) => job.map(c.header, field)}
                style={{ flex: 1, maxWidth: 340 }}
              />
            ),
          },
        ]}
      />
    </>
  );
}

// ---- 3: every row, and what will happen to it ----

const Lines = ({ of, color }) => of.map((m) => <Txt key={m} size={12} weight={600} color={color}>{m}</Txt>);

function Rows({ job }) {
  const { preview, filter, mode } = job;
  const c = preview.counts;
  const errorRows = c.error_rows ?? c.error;
  const rows = preview.records.filter((r) => filter === 'all' || r.status === filter);
  const kitchens = preview.new_kitchens ?? [];
  return (
    <>
      <Heading title="Check the rows" sub={`${foundWords(preview)} found in ${preview.filename}${preview.sheet && preview.sheet !== 'CSV' ? `, sheet ${preview.sheet}` : ''}${c.rows ? ` · ${plural(c.rows, 'row')} read` : ''}`} />
      {errorRows > 0 ? <Note tone="error" title={`${plural(errorRows, 'row')} cannot be imported and will be left out`} text={`Fix ${errorRows === 1 ? 'it' : 'them'} in the file and import again, or go on with the rest.`} /> : null}
      {(preview.orphans || []).map((line) => <Note key={line} tone="error" title={line} />)}
      {kitchens.length ? <Note glyph="kitchen" title={`New ${kitchens.length === 1 ? 'kitchen' : 'kitchens'}: ${kitchens.join(', ')}`} text={`Added with the import. Give ${kitchens.length === 1 ? 'it its' : 'them their'} chefs under Kitchens.`} /> : null}
      {preview.reused?.length ? <Txt size={13} weight={500} color="textSecondary">{preview.reused.length === 1 ? 'Goes into a category you have' : 'Go into categories you have'}: {preview.reused.join(', ')}</Txt> : null}

      {c.update > 0 ? (
        <View accessibilityRole="radiogroup" accessibilityLabel="Rows already on the menu" style={{ gap: 10 }}>
          <Txt size={14} weight={600}>{plural(c.update, 'row is', 'rows are')} already on the menu</Txt>
          <View style={{ flexDirection: 'row', gap: 12 }}>
            <PickCard glyph="plus" title={c.update === 1 ? 'Leave it as it is' : 'Leave them as they are'} text={`Only the ${plural(c.new, 'new row')} ${c.new === 1 ? 'is' : 'are'} added`} on={mode === 'create'} onPress={() => job.setMode('create')} style={{ flex: 1 }} />
            <PickCard glyph="copy" title={`Change ${c.update === 1 ? 'it' : 'them'} to what the file says`} text="Matched by Item ID, or by name within the category" on={mode === 'update'} onPress={() => job.setMode('update')} style={{ flex: 1 }} />
          </View>
        </View>
      ) : null}

      <Groove
        label="Rows shown"
        value={filter}
        onChange={job.setFilter}
        height={38}
        options={[
          { value: 'all', label: `All ${preview.records.length}` },
          { value: 'new', label: `New ${c.new}` },
          { value: 'update', label: `Already on menu ${c.update}` },
          { value: 'error', label: `Errors ${c.error}` },
        ]}
      />
      <DeskTable
        label="Rows of the file"
        rows={rows.slice(0, 200)}
        keyOf={(r) => `${r.kind}-${r.rows.join('.')}-${r.name}`}
        empty="No rows like this in the file"
        dim={(r) => r.status === 'update' && mode === 'create'}
        columns={[
          { key: 'row', title: 'Row', width: 64, cell: (r) => <TabText color="textSecondary">{r.rows.join(', ')}</TabText> },
          {
            key: 'name',
            title: 'Name',
            flex: 2.2,
            cell: (r) => (
              <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
                <Two title={r.name || '(no name)'} sub={[r.kind === 'category' ? 'Category' : null, r.code, r.kind === 'category' ? r.description : null, r.active === false ? 'Inactive' : null, r.addons?.length ? plural(r.addons.length, 'add-on') : null, r.go_with?.length ? `Goes well with ${r.go_with.join(', ')}` : null].filter(Boolean).join(' · ')} />
                <Lines of={r.errors} color="errorText" />
                <Lines of={r.warnings} color="warningText" />
                {r.status === 'update'
                  ? r.changes?.length
                    ? r.changes.map((ch) => <Txt key={ch.field} size={12} weight={500} color="textSecondary" tabular>{ch.field}: {ch.old || 'empty'} → <Txt size={12} weight={600}>{ch.new || 'empty'}</Txt></Txt>)
                    : <Txt size={12} weight={500} color="textSecondary">Same as on the menu now</Txt>
                  : null}
              </View>
            ),
          },
          { key: 'category', title: 'Category', flex: 1.1, cell: (r) => <TabText color="textMid" numberOfLines={2}>{r.category ?? ''}</TabText> },
          { key: 'price', title: 'Price', flex: 1.3, cell: (r) => <Txt size={14} weight={500} tabular numberOfLines={2}>{r.kind === 'category' ? '' : rowPrice(r) ?? ''}</Txt> },
          { key: 'kitchens', title: 'Kitchen', flex: 1.1, cell: (r) => <Txt size={13} weight={500} color="textMid" numberOfLines={2}>{r.kitchens?.join(', ') ?? ''}</Txt> },
          { key: 'status', title: 'Result', width: 130, align: 'right', cell: (r) => <Pill label={r.status === 'update' && mode === 'update' ? 'Will change' : ROW_STATUS[r.status].label} tone={ROW_STATUS[r.status].tone} /> },
        ]}
      />
      {rows.length > 200 ? <Txt size={13} weight={500} color="textSecondary" center>The first 200 of {rows.length} rows.</Txt> : null}
    </>
  );
}

// ---- 4: what was saved ----

function Done({ result, totals }) {
  const s = result.summary;
  const { dishes, notImported, duplicates, clean, created, reused } = totals;
  const list = (names) => (names?.length ? names.join(', ') : 'None');
  return (
    <>
      <View accessibilityLiveRegion="polite" style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
        <PeachTile glyph={clean ? 'check' : 'alert'} tone={clean ? 'successTint' : 'warningTint'} color={clean ? 'successText' : 'warningText'} size={56} radius={16} mark={26} />
        <Heading title={clean ? 'The menu is imported' : 'Imported, with rows left out'} sub={[s.filename, s.rows != null ? `${plural(s.rows, 'row')} read` : null, s.mode === 'update' ? 'matching dishes changed to what the file says' : 'nothing on the menu was overwritten'].filter(Boolean).join(' · ')} />
      </View>
      <Numbers
        cols={3}
        cells={[
          { label: 'Dishes added', value: dishes.created },
          { label: 'Dishes changed', value: dishes.updated },
          { label: 'Rows not imported', value: notImported },
          { label: 'New categories', value: created?.length ?? 0, note: list(created) },
          { label: 'Categories already there', value: reused?.length ?? 0, note: list(reused) },
          { label: 'Duplicates left out', value: duplicates },
        ]}
      />
      {s.kitchens?.length ? <Note glyph="kitchen" title={`${plural(s.kitchens.length, 'kitchen')} added: ${s.kitchens.join(', ')}`} text={`Give ${s.kitchens.length === 1 ? 'it its' : 'them their'} chefs under Kitchens.`} /> : null}
      {result.problems.length ? (
        <View style={{ gap: 6 }}>
          <Txt size={16} weight={600} accessibilityRole="header">Rows to look at</Txt>
          <DeskTable
            label="Rows to look at"
            rows={result.problems.slice(0, 100)}
            keyOf={(p) => `${p.rows.join('.')}-${p.name}`}
            columns={[
              { key: 'row', title: 'Row', width: 64, cell: (p) => <TabText color="textSecondary">{p.rows.join(', ')}</TabText> },
              { key: 'name', title: 'Name', flex: 1, cell: (p) => <Txt size={14} weight={600} numberOfLines={2}>{p.name || '(no name)'}</Txt> },
              { key: 'why', title: 'Why', flex: 2, cell: (p) => <Txt size={13} weight={500} color="textMid" style={{ flex: 1 }}>{[...p.errors, p.result_message, ...p.warnings].filter(Boolean).join('. ')}</Txt> },
              { key: 'result', title: 'Result', width: 130, align: 'right', cell: (p) => <Pill label={RESULT[p.result] ?? 'Warning'} tone={p.result === 'failed' ? 'error' : p.result === 'skipped' ? 'warning' : 'neutral'} /> },
            ]}
          />
          {result.problems.length > 100 ? <Txt size={13} weight={500} color="textSecondary">And {result.problems.length - 100} more in the error report.</Txt> : null}
        </View>
      ) : null}
    </>
  );
}
