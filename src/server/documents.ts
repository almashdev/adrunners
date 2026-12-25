import 'server-only';
import { runPdfJobs, signedCopyHandler, type EsignDb } from '@almash/kit/esign';
import { storage } from '@/integrations/storage';
import type { FnName } from '@/lib/db/types';
import { rpc } from './db';
import { signedDocHandler } from './sign-doc';

// The document store (kit esign): signed copies of the advertising terms with their certificate, made by the PDF job
// after the advertiser signs, kept in the server's own storage and served only after a permission check.

const db: EsignDb = { rpc: <T>(fn: string, args?: Record<string, unknown>) => rpc<T>(fn as FnName, args ?? {}) };

/** Minute tick: file the signed copies waiting. Without storage the jobs stay queued and run once it is set. */
export async function runDocumentJobs(origin: string): Promise<{ done: number; failed: number }> {
  const store = await storage();
  if (!store) return { done: 0, failed: 0 };
  const r = await runPdfJobs(db, { signed_copy: signedDocHandler(signedCopyHandler(db, store, { verifyUrl: `${origin}/terms#advertising` })) });
  return { done: r.done, failed: r.failed };
}

export type Who = { authId: string } | { staffId: string };
export async function documentResponse(who: Who, id: string): Promise<Response> {
  const none = new Response('Not found', { status: 404, headers: { 'cache-control': 'no-store' } });
  if (!/^[0-9a-f-]{36}$/.test(id)) return none;
  const d = await rpc<{ storage_key: string; content_type: string; filename: string } | null>('document_for', 'authId' in who ? { p_doc: id, p_auth: who.authId } : { p_doc: id, p_staff: who.staffId });
  const store = d ? await storage() : null;
  const got = d && store ? await store.get(d.storage_key) : null;
  if (!d || !got) return none;
  return new Response(got.body as BodyInit, { headers: {
    'content-type': d.content_type, 'content-length': String(got.body.length), 'content-disposition': `attachment; filename="${d.filename.replace(/[^A-Za-z0-9._-]/g, '-')}"`,
    'x-content-type-options': 'nosniff', 'content-security-policy': "default-src 'none'; sandbox", 'cache-control': 'private, no-store', 'x-robots-tag': 'noindex' } });
}
