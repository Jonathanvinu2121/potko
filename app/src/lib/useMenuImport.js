// Importing the menu from a CSV or Excel file: template, choose the file, match the columns if its
// headings differ, see every row with its problems, choose "create new only" or "update matching",
// import, summary. The phone's page and the desktop's page are both drawn from this.
// Nothing on the menu is ever overwritten without that choice.
import { useState } from 'react';
import { useMenuAdmin } from '../store/menu';
import { toast } from '../store/toast';
import { api } from './api';
import { pickSpreadsheet, readSpreadsheet, saveServerFile, XLSX_MIME } from './files';
import { money, plural } from './format';

// One import for the whole menu, whether it is started from Add Category or from Add Items in a
// category: the combined file has one row per dish with its category in the same row.
export const INCLUDES = [
  'One row per dish, with its Category ID, Category Name and Category Description',
  'Item Name and Category Name (required); Item ID is made for you if empty, and updates the dish when the file is imported again',
  'Base Price, or Portions and Prices as Half:180|Full:280',
  'Add-ons and Prices as Extra Gravy:30|Extra Paneer:50',
  'Open Price, Tax Mode (Restaurant, Custom or None), Item Status, Display Order',
  'Kitchen Terminals as Main Kitchen|Tandoor, and Suggested Item IDs for Go Well With',
  'Existing categories and kitchens are reused, never duplicated; new ones are created with their dishes',
];
export const ROW_STATUS = {
  new: { label: 'New', tone: 'success' },
  update: { label: 'Already on menu', tone: 'warning' },
  error: { label: 'Error', tone: 'error' },
};
export const RESULT = { created: 'Created', updated: 'Updated', skipped: 'Skipped', failed: 'Not imported' };

// What a dish of the file costs, in words.
export const rowPrice = (r) => (r.open_price ? 'Open price' : r.portions ? r.portions.map((p) => `${p.label} ${money(p.price)}`).join(', ') : r.price !== undefined && r.price !== null ? money(r.price) : null);

// What was found in the file, in words: 24 dishes and 3 new categories.
export function foundWords(preview) {
  const c = preview.counts;
  const categories = c.new_categories ?? c.categories;
  return [categories ? plural(categories, 'new category', 'new categories') : null, c.items ? plural(c.items, 'dish', 'dishes') : null].filter(Boolean).join(' and ') || 'Nothing new';
}

const fail = (err) => toast(err.message, { icon: 'alert-circle-outline', tone: 'error', duration: 6000 });

export function useMenuImport(kind) {
  const [step, setStep] = useState('choose'); // choose -> map -> preview -> done
  const [file, setFile] = useState(null); // { name, data }
  const [preview, setPreview] = useState(null);
  const [mapping, setMapping] = useState({});
  const [mode, setMode] = useState('create');
  const [filter, setFilter] = useState('all');
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(null); // 'check' | 'import' | 'report' | 'template-xlsx' | 'template-csv'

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
  const take = async (read) => {
    try {
      const picked = await read();
      if (!picked) return;
      setFile(picked);
      await check(picked, null);
    } catch (err) {
      fail(err);
    }
  };
  const save = (name, path, as, mime) => {
    setBusy(name);
    saveServerFile(path, as, mime)
      .catch(fail)
      .finally(() => setBusy(null));
  };

  const willImport = preview?.counts ? preview.counts.new + (mode === 'update' ? preview.counts.update : 0) : 0;
  return {
    step, setStep, file, preview, mapping, mode, setMode, filter, setFilter, result, busy, willImport,
    choose: () => take(pickSpreadsheet),
    drop: (dropped) => take(() => readSpreadsheet(dropped)),
    // Columns that hold something are given once: a field already taken is not offered again.
    map: (header, field) => setMapping((m) => ({ ...m, [header]: field })),
    fieldsFor: (header) => preview.fields.filter((f) => !Object.entries(mapping).some(([other, field]) => field === f.key && other !== header)),
    missing: preview?.fields ? preview.fields.filter((f) => f.required && !Object.values(mapping).includes(f.key)) : [],
    matched: () => check(file, mapping),
    template: (format) => save(`template-${format}`, `/menu/import/template?kind=${kind}&format=${format}`, `POTKO_Menu_Import_Template.${format}`, format === 'csv' ? 'text/csv' : XLSX_MIME),
    report: () => save('report', `/menu/import/${result.id}/errors.csv`, 'potko-import-report.csv', 'text/csv'),
    commit: async () => {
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
    },
  };
}

// The summary in numbers. Every one is the server's count of what was saved, never worked out here.
export function importTotals(result) {
  const s = result.summary;
  const dishes = s.items ?? { created: s.created, updated: s.updated, skipped: s.skipped, failed: s.failed };
  const notImported = s.rows_failed ?? s.failed;
  return { dishes, notImported, duplicates: s.duplicates ?? dishes.skipped, clean: notImported === 0, created: s.categories_created, reused: s.categories_reused, hasReport: s.failed + s.skipped + s.warnings > 0 };
}
