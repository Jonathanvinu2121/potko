// A report as a file for a spreadsheet: tables under their titles, one after another.
//   sections  [{ title, head: ['Dish', 'Sold'], rows: [['Butter Naan', 12]] }]
import { saveText } from './files';

// Words that begin like a formula would be worked out by the spreadsheet; an apostrophe keeps them words.
const cell = (value) => {
  if (value == null) return '';
  if (typeof value === 'number') return String(value);
  const words = /^[=+\-@\t\r]/.test(value) ? `'${value}` : String(value);
  return /[",\n\r]/.test(words) ? `"${words.replace(/"/g, '""')}"` : words;
};
export const toCsv = (sections) => sections.map((s) => [[s.title], ...(s.head ? [s.head] : []), ...s.rows].map((row) => row.map(cell).join(',')).join('\r\n')).join('\r\n\r\n');

// The mark at the start (BOM) tells Excel that ₹ and names are in UTF-8.
export const saveCsv = (name, sections) => saveText(name, `\uFEFF${toCsv(sections)}`, 'text/csv');
