import 'server-only';
import { runGscSyncNow, type GscConfig, type GscSummary } from '@almash/kit/seo';
import { env } from '@/lib/env';

// Outside search services: Google Search Console (kit runGscSync over fetch) and IndexNow. Each takes the fetch it
// uses, so the tests and SEARCH_PROVIDER=fake (never in production) run them against canned answers.
export interface IndexNowResult { ok: boolean; status: number; note?: string }

export const gscConfig = (origin: string): GscConfig => ({
  keys: env.raw('GOOGLE_CLIENT_ID') && env.raw('GOOGLE_CLIENT_SECRET') ? { id: env.raw('GOOGLE_CLIENT_ID'), secret: env.raw('GOOGLE_CLIENT_SECRET') } : null,
  origin, callbackUrl: `${origin.replace(/\/$/, '')}/staff/seo/callback`, inspectRoom: 40
});

async function fetcher(): Promise<typeof fetch> {
  return !env.isProduction && env.raw('SEARCH_PROVIDER') === 'fake' ? (await import('./fake')).fakeSearchFetch : fetch;
}

export async function gscSync(origin: string, db: { begin(): Promise<{ due: boolean }>; finish(p: Record<string, unknown>): Promise<unknown> }): Promise<GscSummary> {
  return runGscSyncNow(gscConfig(origin), db, await fetcher());
}

/** One IndexNow call: up to 10,000 addresses of this host. 200 and 202 both mean taken. */
export async function indexNow(origin: string, key: string, paths: string[], f?: typeof fetch): Promise<IndexNowResult> {
  const base = origin.replace(/\/$/, '');
  try {
    const r = await (f ?? (await fetcher()))('https://api.indexnow.org/indexnow', { method: 'POST', headers: { 'content-type': 'application/json; charset=utf-8' }, signal: AbortSignal.timeout(15_000),
      body: JSON.stringify({ host: new URL(base).host, key, keyLocation: `${base}/indexnow.txt`, urlList: paths.slice(0, 10_000).map((p) => base + p) }) });
    return { ok: r.status === 200 || r.status === 202, status: r.status, note: r.status === 429 ? 'Too many requests: waiting until the next run' : r.status === 403 ? 'The key file was not accepted' : undefined };
  } catch { return { ok: false, status: 0, note: 'IndexNow did not answer' }; }
}
