import 'server-only';
import { sharedRead } from '@almash/kit/db';
import { SLUG } from '@/lib/env';

// Careers sync from the central Almash hub (the contract every business uses):
//   GET https://almash.ca/api/careers/roles?business=adrunners  ->  { roles: [{ id, title, business, type, location, summary, apply_url }], updated_at }
// This page shows AdRunners' open roles only, and every Apply button opens the central application on almash.ca.
// No applicant data is kept here and pay is never read.
export const CAREERS_HOME = 'https://almash.ca/careers';
const FEED_HOST = (process.env.CAREERS_FEED_URL ?? 'https://almash.ca').replace(/\/$/, '');
export interface Role { id: string; title: string; location: string | null; type: string | null; summary: string | null; applyUrl: string }
const text = (v: unknown, max: number): string | null => (typeof v === 'string' && v.trim() ? v.trim().replace(/<[^>]*>/g, '').slice(0, max) : null);
/** Apply links must stay on almash.ca (or the feed's own host in a test); anything else falls back to the central careers page. */
const applyUrl = (v: unknown): string => {
  if (typeof v !== 'string') return CAREERS_HOME;
  try { const u = new URL(v); return (u.protocol === 'https:' && (u.hostname === 'almash.ca' || u.hostname.endsWith('.almash.ca'))) || u.origin === FEED_HOST ? u.toString() : CAREERS_HOME; } catch { return CAREERS_HOME; }
};

/** The feed is outside this app: only plain text fields are taken and ids must be simple. */
export function cleanRoles(body: unknown): Role[] {
  const list = Array.isArray((body as { roles?: unknown })?.roles) ? (body as { roles: unknown[] }).roles : [];
  return list.flatMap((r): Role[] => {
    const o = r as Record<string, unknown>;
    const id = typeof o?.id === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(o.id) ? o.id : null, title = text(o?.title, 120);
    if (!id || !title || o.business !== SLUG) return [];
    return [{ id, title, location: text(o.location, 80), type: text(o.type, 40), summary: text(o.summary, 400), applyUrl: applyUrl(o.apply_url) }];
  }).slice(0, 50);
}

/** Open roles, shared for a few minutes. Null when the feed cannot be read: the page then links to the central careers page. */
export const openRoles = (): Promise<Role[] | null> => sharedRead('careers', async () => {
  const res = await fetch(`${FEED_HOST}/api/careers/roles?business=${SLUG}`, { signal: AbortSignal.timeout(4000), headers: { accept: 'application/json' }, cache: 'no-store' });
  if (!res.ok) throw new Error('careers feed');
  return cleanRoles(await res.json());
}).catch(() => null);
