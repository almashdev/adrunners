// Reading the partner area's request bodies. Pure: lengths are capped before anything else reads them (checklist 2).
export const PARTNER_TOKEN = /^[0-9a-f]{64}$/;
const SESSION = /^[A-Za-z0-9_-]{43}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const obj = (b: unknown): Record<string, unknown> => (b && typeof b === 'object' ? b : {}) as Record<string, unknown>;

/** The email address typed for an investor link (up to 254 characters), or null. */
export function readInvestorEmail(b: unknown): string | null {
  const e = typeof obj(b).email === 'string' ? (obj(b).email as string).trim().slice(0, 254) : '';
  return /^[^@\s<>]+@[^@\s<>]+\.[^@\s<>]+$/.test(e) ? e : null;
}
/** The one-time link token from what was pasted or opened: the 43 characters after /investor/in/, or the bare token. */
export function readInvestorLink(b: unknown): string | null {
  const v = typeof obj(b).link === 'string' ? (obj(b).link as string).trim().slice(0, 600) : '';
  const m = /\/investor\/in\/([A-Za-z0-9_-]{43})(?![A-Za-z0-9_-])/.exec(v);
  if (m) return m[1]!;
  return SESSION.test(v) ? v : null;
}
/** A partner link token from what was pasted or opened: the 64 hex characters after /my-partner/, /my-statement/, /my-routes/ or /print-job/, or the bare token. */
export function readPartnerToken(b: unknown): string | null {
  const v = typeof obj(b).token === 'string' ? (obj(b).token as string).trim().slice(0, 600) : '';
  const m = /\/(?:my-partner|my-statement|my-routes|print-job)\/([0-9a-f]{64})(?![0-9a-f])/.exec(v);
  if (m) return m[1]!;
  return PARTNER_TOKEN.test(v) ? v : null;
}
export const readDocumentId = (b: unknown): string | null => (typeof obj(b).item === 'string' && UUID.test(obj(b).item as string) ? (obj(b).item as string) : null);
/** The bank form: every field as typed, capped. The database and saveDistributorBank check the numbers. */
export function readBank(b: unknown): { holder: string; institution_no: string; transit_no: string; account_no: string } | null {
  const o = obj(b);
  const s = (k: string, n: number) => (typeof o[k] === 'string' ? (o[k] as string).trim().slice(0, n) : '');
  const f = { holder: s('holder', 120), institution_no: s('institution_no', 3), transit_no: s('transit_no', 5), account_no: s('account_no', 15) };
  return f.holder && f.institution_no && f.transit_no && f.account_no ? f : null;
}
/** A phone's alert registration: the FCM token, the platform and a short device name, or null. */
export function readPush(b: unknown): { push: string; platform: 'ios' | 'android'; device: string } | null {
  const o = obj(b);
  if (typeof o.push !== 'string' || !/^[\w:.-]{20,400}$/.test(o.push)) return null;
  return { push: o.push, platform: o.platform === 'android' ? 'android' : 'ios', device: (typeof o.device === 'string' ? o.device : '').replace(/[^\p{L}\p{N} ._'-]/gu, '').slice(0, 80) || 'Phone' };
}
