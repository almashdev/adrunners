// Bank statement lines pasted by Finance (0057): one line per row, as a bank's CSV export or typed by hand.
// Accepted: "2026-11-04, INTERAC E-TRF, 113.00", tabs instead of commas, dates as YYYY-MM-DD or MM/DD/YYYY, amounts
// with $ and thousands commas inside quotes, (12.34) or -12.34 for money out, and a debit and a credit column (the
// last two fields, one of them empty). A header row and blank rows are skipped. Anything else is reported by row,
// including a row with two amounts (an amount and a running balance), which is never guessed.
import { amountText } from '@almash/kit/native-app/typing';
export interface BankLine { on: string; cents: number; text: string }

const split = (row: string): string[] => {
  if (row.includes('\t')) return row.split('\t').map((c) => c.trim());
  const out: string[] = []; let cur = '', q = false;
  for (const ch of row) { if (ch === '"') q = !q; else if (ch === ',' && !q) { out.push(cur.trim()); cur = ''; } else cur += ch; }
  out.push(cur.trim());
  return out;
};
const day = (s: string): string | null => {
  let m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(s);
  if (m) return `${m[3]}-${m[1]!.padStart(2, '0')}-${m[2]!.padStart(2, '0')}`;
  return null;
};
const money = (s: string): number | null => {
  const below = /^\s*\$?\s*\(.*\)\s*$/.test(s), t = amountText(below ? s.replace(/[()]/g, '') : s);
  const m = /^(-)?(\d{1,9})(?:\.(\d{1,2}))?$/.exec(t);
  if (!m) return null;
  const cents = Number(m[2]) * 100 + Number((m[3] ?? '0').padEnd(2, '0'));
  return below || m[1] ? -cents : cents;
};

export function parseBankLines(text: string): { lines: BankLine[]; problems: string[] } {
  const lines: BankLine[] = [], problems: string[] = [];
  text.split(/\r?\n/).forEach((raw, i) => {
    const row = raw.trim();
    if (!row) return;
    const c = split(row);
    const on = day(c[0] ?? '');
    if (!on) { if (i > 0 || /\d/.test(c[0] ?? '')) problems.push(`Row ${i + 1}: the first field is not a date.`); return; }
    const last = c[c.length - 1] ?? '', prev = c.length > 2 ? c[c.length - 2] ?? '' : '';
    let cents: number | null;
    let textEnd = c.length - 1;
    // a debit and a credit column: one is filled, the other empty
    if (c.length >= 4 && (last === '' || prev === '') && (money(last) !== null || money(prev) !== null)) {
      const out = money(prev), inn = money(last);
      cents = out !== null && out !== 0 ? -Math.abs(out) : inn;
      textEnd = c.length - 2;
    } else if (c.length >= 4 && money(last) !== null && money(prev) !== null) {
      problems.push(`Row ${i + 1}: two amounts (perhaps an amount and a balance). Keep only date, description, amount.`); return;
    } else cents = money(last);
    if (cents === null || cents === 0) { problems.push(`Row ${i + 1}: the amount could not be read.`); return; }
    lines.push({ on, cents, text: c.slice(1, textEnd).filter(Boolean).join(' ').slice(0, 300) });
  });
  return { lines, problems };
}
