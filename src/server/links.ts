import 'server-only';
import { createHmac } from 'node:crypto';
import { env } from '@/lib/env';
import { constantTimeEqual } from './request';

// Signed links in emails (unsubscribe). The signature is an HMAC with the server's link secret.
const sign = (purpose: string, value: string) => createHmac('sha256', env.linkSecret).update(`${purpose}|${value}`).digest('base64url').slice(0, 32);
/** `page` is the link a person taps; the one-click address (List-Unsubscribe-Post) is the same link on /api. */
export function unsubscribeUrl(origin: string, email: string, page = '/unsubscribe'): string {
  const e = Buffer.from(email.toLowerCase()).toString('base64url');
  return `${origin.replace(/\/$/, '')}${page}?e=${e}&s=${sign('unsub', email.toLowerCase())}`;
}
/** The private page of the emails about new run dates (0212). The id alone opens nothing: the signature does. */
export const runNewsPath = (id: string): string => `/run-news/${id}-${sign('run-news', id)}`;
export function readRunNews(key: string): string | null {
  const m = /^([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})-([A-Za-z0-9_-]{32})$/.exec(key);
  return m && env.linkSecret && constantTimeEqual(sign('run-news', m[1]!), m[2]!) ? m[1]! : null;
}
export function readUnsubscribe(e: string | null, s: string | null): string | null {
  if (!e || !s || !env.linkSecret) return null;
  let email: string;
  try { email = Buffer.from(e, 'base64url').toString('utf8'); } catch { return null; }
  return /^[^@\s]+@[^@\s]+$/.test(email) && constantTimeEqual(sign('unsub', email), s) ? email : null;
}
