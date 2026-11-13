import 'server-only';
import { createHmac } from 'node:crypto';
import { env } from '@/lib/env';
import { constantTimeEqual } from './request';

// Signed links in emails (unsubscribe). The signature is an HMAC with the server's link secret.
const sign = (purpose: string, value: string) => createHmac('sha256', env.linkSecret).update(`${purpose}|${value}`).digest('base64url').slice(0, 32);
export function unsubscribeUrl(origin: string, email: string): string {
  const e = Buffer.from(email.toLowerCase()).toString('base64url');
  return `${origin.replace(/\/$/, '')}/unsubscribe?e=${e}&s=${sign('unsub', email.toLowerCase())}`;
}
export function readUnsubscribe(e: string | null, s: string | null): string | null {
  if (!e || !s || !env.linkSecret) return null;
  let email: string;
  try { email = Buffer.from(e, 'base64url').toString('utf8'); } catch { return null; }
  return /^[^@\s]+@[^@\s]+$/.test(email) && constantTimeEqual(sign('unsub', email), s) ? email : null;
}
