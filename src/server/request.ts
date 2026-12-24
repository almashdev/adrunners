import 'server-only';
import { clientIp as clientAddress } from '@/lib/identity';
import { crossSiteWriteRefused } from '@almash/kit/security';

// Cloudflare's CF-Connecting-IP only (Caddy takes traffic from Cloudflare's ranges and overwrites it). X-Forwarded-For is
// never read: anyone can write it. A missing or malformed value is 'unknown', one shared rate-limit bucket.
export const clientIp = (req: Request): string => clientAddress(req.headers);

export const json = (body: unknown, status = 200, headers: Record<string, string> = {}): Response =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers } });

/** A write from another website is refused. */
export function crossSite(req: Request): boolean {
  const host = req.headers.get('x-forwarded-host') ?? req.headers.get('host');
  const proto = req.headers.get('x-forwarded-proto') ?? new URL(req.url).protocol.replace(':', '');
  const self = host ? `${proto}://${host}${new URL(req.url).pathname}` : req.url;
  return crossSiteWriteRefused(req.method, self, req.headers.get('origin'), req.headers.get('sec-fetch-site'));
}

/** The body as bytes, read no further than maxBytes: a longer one is dropped while it arrives, whatever length it claims. */
async function readBytes(req: Request, maxBytes: number): Promise<Uint8Array | null> {
  if (Number(req.headers.get('content-length') ?? 0) > maxBytes) return null;
  const reader = req.body?.getReader();
  if (!reader) return new Uint8Array();
  const parts: Uint8Array[] = []; let n = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    n += value.byteLength;
    if (n > maxBytes) { await reader.cancel().catch(() => undefined); return null; }
    parts.push(value);
  }
  const all = new Uint8Array(n); let at = 0;
  for (const c of parts) { all.set(c, at); at += c.byteLength; }
  return all;
}
/** The body as text, or null when it is larger than maxBytes. */
export async function readText(req: Request, maxBytes: number): Promise<string | null> {
  const b = await readBytes(req, maxBytes);
  return b === null ? null : new TextDecoder().decode(b);
}
/** An uploaded form, or null when it is larger than maxBytes or not a form. */
export async function readForm(req: Request, maxBytes: number): Promise<FormData | null> {
  const type = req.headers.get('content-type') ?? '';
  const b = await readBytes(req, maxBytes).catch(() => null);
  return b === null ? null : new Response(b as BodyInit, { headers: { 'content-type': type } }).formData().catch(() => null);
}
/** Payment and email services send small events: more than this is not one. */
export const WEBHOOK_MAX = 1_000_000;

/** Reads a JSON body no larger than maxBytes. Null when it is missing, too big or not an object. */
export async function readJson(req: Request, maxBytes = 20_000): Promise<Record<string, unknown> | null> {
  const text = await readText(req, maxBytes).catch(() => null);
  if (!text) return null;
  try { const v = JSON.parse(text) as unknown; return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null; } catch { return null; }
}

export function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}
