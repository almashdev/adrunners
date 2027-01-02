import 'server-only';
import { createHash } from 'node:crypto';
import { revalidatePath } from 'next/cache';
import { storageKey } from '@almash/kit/security';
import type { SignMail } from '@almash/kit/sign-docs';
import { LINK_TOKEN } from '@/features/routes/model';
import { storage } from '@/integrations/storage';
import { Refusal, rpc } from './db';
import { linkMay } from './routes';
import { postSignMail } from './sign-docs';
import type { ActState } from './staff-act';
import { door, type DoorStaff } from './staff';

// The program terms of distributors (0222). The text is a draft of an Admin. Publishing makes one PDF of it, and the tick gives each
// distributor that PDF as a document to sign: the page to sign, the record of the signature and the signed copy are the ones of Documents.

/** Admin: the draft becomes the version that counts. The PDF is made from the text the database still has when it is saved. */
export async function publishProgramTerms(staff: DoorStaff): Promise<ActState> {
  const store = await storage();
  if (!store) return { ok: false, message: 'File storage is not available right now. Nothing was published.' };
  let key = '';
  try {
    const { draft } = await door<{ draft: { version: number; body: string } | null }>(staff, 'admin_read', 'program_terms');
    if (!draft) return { ok: false, message: 'There is no draft to publish. Save your changes first.' };
    const { programTermsPdf } = await import('./pdf');
    const { bytes, pages, fields } = await programTermsPdf(draft.body, draft.version);
    key = storageKey('sign', 'pdf');
    await store.put(key, bytes, 'application/pdf');
    const r = await door<{ message: string }>(staff, 'admin_do', 'program_terms_publish', { body: draft.body, file_key: key, file_sha256: createHash('sha256').update(bytes).digest('hex'), bytes: bytes.length, pages, fields });
    revalidatePath('/staff/terms');
    return { ok: true, message: r.message };
  } catch (e) {
    if (key && e instanceof Refusal) await store.delete(key).catch(() => undefined);
    return { ok: false, message: e instanceof Refusal ? e.message : 'That did not save. Try again in a moment.' };
  }
}

/** The tick: each distributor gets the version that counts, a reminder, and then Operations a To do. Nothing before an Admin published. */
export const sendProgramTerms = async (): Promise<number> => postSignMail(await rpc<SignMail[]>('job_program_terms'));

/** The address of the copy this distributor still has to sign, or null. */
export async function programTermsLink(token: string): Promise<string | null> {
  if (!LINK_TOKEN.test(token) || !(await linkMay('terms-link', token, 30, '1 hour'))) return null;
  return rpc<string | null>('program_terms_link', { p_token: token });
}
