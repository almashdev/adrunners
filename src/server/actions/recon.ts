'use server';

import { runBankPaste, type ActState } from '../staff-act';
import { currentStaff } from '../staff';

/** Paste bank statement lines (0057). The rule: src/server/staff-act.ts runBankPaste, shared with the native app. */
export async function pasteBankLines(_prev: ActState, form: FormData): Promise<ActState> {
  const staff = await currentStaff();
  if (!staff) return { ok: false, message: 'Your session ended. Sign in again.' };
  return runBankPaste(staff, String(form.get('lines') ?? ''));
}
