'use server';

import { revalidatePath } from 'next/cache';
import { parseBankLines } from '@/lib/bank-lines';
import { Refusal } from '../db';
import { currentStaff, door } from '../staff';
import type { ActState } from './staff';

/** Paste bank statement lines (0056): read here, matched by the database. A row that cannot be read stops the paste. */
export async function pasteBankLines(_prev: ActState, form: FormData): Promise<ActState> {
  const staff = await currentStaff();
  if (!staff) return { ok: false, message: 'Your session ended. Sign in again.' };
  const { lines, problems } = parseBankLines(String(form.get('lines') ?? '').slice(0, 100_000));
  if (problems.length) return { ok: false, message: `${problems.slice(0, 3).join(' ')} Nothing was added.` };
  if (!lines.length) return { ok: false, message: 'Paste at least one bank line.' };
  try {
    const r = await door<{ added: number; skipped: number; matched: number }>(staff, 'staff_do', 'bank_lines_add', { lines });
    revalidatePath('/staff', 'layout');
    return { ok: true, message: `${r.added} added, ${r.matched} matched at once${r.skipped ? `, ${r.skipped} already pasted before` : ''}.` };
  } catch (e) {
    return { ok: false, message: e instanceof Refusal ? e.message : 'That did not save. Try again in a moment.' };
  }
}
