// Pure rules for StaffForm and StaffList (tested in staff.test.ts).
import { amountText } from '@almash/kit/native-app/typing';
export type FieldKind = 'text' | 'textarea' | 'money' | 'number' | 'date' | 'select' | 'switch' | 'email' | 'phone' | /** a town, or a neighbourhood, with names to tap */ 'city' | 'hood';
export interface FieldSpec { name: string; label: string; kind?: FieldKind; required?: boolean; options?: Array<{ value: string; label: string }>; hint?: string; max?: number; /** may go below zero: an iPhone's number keys have no minus */ minus?: boolean }

/** A field's value is ready to send: money is dollars with up to 2 decimals, a date is YYYY-MM-DD, a select is one of its options. */
export function fieldProblem(f: FieldSpec, v: string): string | null {
  const t = v.trim();
  if (!t) return f.required ? 'missing' : null;
  if (f.kind === 'money' && !/^\d{1,9}(\.\d{1,2})?$/.test(amountText(t))) return 'money';
  if (f.kind === 'number' && !Number.isFinite(Number(t))) return 'number';
  if (f.kind === 'date' && !/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(t)) return 'date';
  if (f.kind === 'select' && f.options && !f.options.some((o) => o.value === t)) return 'select';
  return null;
}
/** "Add the title and a due date." style list of what stops a form from sending, beside the send button. Empty when ready. */
export function whatIsMissing(fields: FieldSpec[], values: Record<string, string>): string {
  const bad = fields.map((f) => ({ f, p: f.kind === 'switch' ? null : fieldProblem(f, values[f.name] ?? '') })).filter((x) => x.p);
  if (!bad.length) return '';
  const words = bad.map(({ f, p }) => (p === 'missing' ? f.label.toLowerCase() : p === 'money' ? `${f.label.toLowerCase()} as dollars, like 120.50` : p === 'date' ? `${f.label.toLowerCase()} as a date, like 2026-12-15` : `a valid ${f.label.toLowerCase()}`));
  return `Add ${words.length === 1 ? words[0] : `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}`}.`;
}
/** The values as the site's form sends them: money without $ and commas, every value cut at the field's max (4000). */
export function formValues(fields: FieldSpec[], values: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const f of fields) {
    const v = values[f.name];
    if (v === undefined) continue;
    out[f.name] = (f.kind === 'money' ? amountText(v) : f.kind === 'switch' ? (v === 'true' ? 'true' : 'false') : v.trim()).slice(0, f.max ?? 4000);
  }
  return out;
}

/** Newest first by created_at (or at), the rule for every new staff list. Rows without a time keep their order. */
export function newestFirst<T>(rows: T[]): T[] {
  const t = (r: T) => { const o = r as Record<string, unknown>; const v = o.created_at ?? o.at; return typeof v === 'string' ? Date.parse(v) || 0 : 0; };
  return rows.map((r, i) => ({ r, i })).sort((a, b) => t(b.r) - t(a.r) || a.i - b.i).map((x) => x.r);
}
/** A search over every text value of a row, case and accent blind. */
export function matches(row: unknown, q: string): boolean {
  const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  const want = fold(q.trim());
  if (!want) return true;
  return Object.values((row ?? {}) as Record<string, unknown>).some((v) => (typeof v === 'string' || typeof v === 'number') && fold(String(v)).includes(want));
}
/** What a form shows once it was saved. A box the form opens without a value of its own (a drop, a note, a tick to go ahead) is empty again, so it is
 *  not recorded twice. A box in `initial` shows a saved value, empty or not: what was typed stays, or a second save would erase it. */
export function afterSave(fields: FieldSpec[], initial: Record<string, string>, typed: Record<string, string>): Record<string, string> {
  return { ...typed, ...Object.fromEntries(fields.filter((f) => f.kind !== 'select' && !(f.name in initial)).map((f) => [f.name, ''])) };
}
