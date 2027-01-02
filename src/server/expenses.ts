import 'server-only';
import { checkUpload, RULES, storageKey } from '@almash/kit/security';
import { storage } from '@/integrations/storage';
import { ROUTE_ID } from '@/features/routes/model';
import { Refusal } from './db';
import { storedDownload } from './print-job';
import { redraw } from './routes';
import { door, type DoorStaff } from './staff';

export const RECEIPT_MAX = 15 * 1024 * 1024;
type Out = { ok: true } | { ok: false; status: number; message: string };

/** The receipt of an expense (0204): a PDF or a picture, read from its bytes. A new one replaces the one before. Finance and Admins: the door decides. */
export async function saveReceipt(staff: DoorStaff, id: string, file: File): Promise<Out> {
  if (!ROUTE_ID.test(id)) return { ok: false, status: 400, message: 'That expense was not found.' };
  if (file.size === 0) return { ok: false, status: 400, message: 'The file is empty.' };
  if (file.size > RECEIPT_MAX) return { ok: false, status: 413, message: 'The file is larger than 15 MB.' };
  const store = await storage();
  if (!store) return { ok: false, status: 503, message: 'File upload is not available right now.' };
  let bytes = new Uint8Array(await file.arrayBuffer());
  const check = checkUpload(bytes, { kind: RULES.document.kind, maxBytes: RECEIPT_MAX });
  if (!check.ok) return { ok: false, status: 415, message: 'That file type is not accepted. Upload a PNG, a JPEG or a PDF.' };
  const pdf = check.ext === 'pdf';
  if (!pdf) {
    const pic = await redraw(bytes);
    if (!pic) return { ok: false, status: 415, message: 'The picture could not be read. Take it again.' };
    bytes = new Uint8Array(pic.big);
  }
  const key = storageKey('expense-receipts', pdf ? 'pdf' : 'jpg'), type = pdf ? 'application/pdf' : 'image/jpeg';
  try {
    await store.put(key, bytes, type);
    const out = await door<{ replaced: string | null }>(staff, 'staff_do', 'expense_receipt_set', { id, storage_key: key, content_type: type });
    if (out.replaced) await store.delete(out.replaced).catch(() => undefined);
    return { ok: true };
  } catch (e) {
    await store.delete(key).catch(() => undefined);
    return e instanceof Refusal ? { ok: false, status: 409, message: e.message } : { ok: false, status: 503, message: 'The receipt could not be saved just now. Try again in a moment.' };
  }
}
/** Opens the receipt of an expense. */
export async function receiptFile(staff: DoorStaff, id: string): Promise<Response> {
  const f = ROUTE_ID.test(id) ? await door<{ storage_key: string; content_type: string; number: string } | null>(staff, 'staff_read', 'expense_receipt_file', { id }).catch(() => null) : null;
  return storedDownload(f, 'receipt');
}
