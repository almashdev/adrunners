import { DEFAULT_DOMAIN } from '../../lib/domain.ts';
// Canned answers of Google's token and Search Console endpoints and of IndexNow, for the local stack and the tests.
export const fakeSearchCalls: Array<{ url: string; method: string; body: string }> = [];
const json = (v: unknown, status = 200) => new Response(JSON.stringify(v), { status, headers: { 'content-type': 'application/json' } });

export const fakeSearchFetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = String(input), method = init?.method ?? 'GET', body = typeof init?.body === 'string' ? init.body : String(init?.body ?? '');
  fakeSearchCalls.push({ url, method, body });
  if (url.startsWith('https://api.indexnow.org/')) return new Response(null, { status: 202 });
  if (url.startsWith('https://oauth2.googleapis.com/token')) return json({ access_token: 'fake-access', refresh_token: 'fake-refresh', scope: 'openid email https://www.googleapis.com/auth/webmasters' });
  if (url.endsWith('/webmasters/v3/sites') || url.endsWith('/sites')) return json({ siteEntry: [{ siteUrl: `sc-domain:${DEFAULT_DOMAIN}`, permissionLevel: 'siteOwner' }] });
  if (url.includes('/searchAnalytics/query')) {
    const dims = (JSON.parse(body || '{}') as { dimensions?: string[] }).dimensions ?? [];
    if (dims.length === 0) return json({ rows: [{ clicks: 12, impressions: 480, ctr: 0.025, position: 14.2 }] });
    if (dims.length === 1) return json({ rows: [{ keys: [`https://${DEFAULT_DOMAIN}/pricing`], clicks: 9, impressions: 300, ctr: 0.03, position: 11 }, { keys: [`https://${DEFAULT_DOMAIN}/areas`], clicks: 3, impressions: 180, ctr: 0.0167, position: 18 }] });
    return json({ rows: [{ keys: [`https://${DEFAULT_DOMAIN}/pricing`, 'door hanger prices'], clicks: 9, impressions: 300, ctr: 0.03, position: 11 }] });
  }
  if (url.includes('/sitemaps/')) return new Response(null, { status: 204 });
  if (url.includes('urlInspection')) return json({ inspectionResult: { indexStatusResult: { coverageState: 'Submitted and indexed', verdict: 'PASS' } } });
  return json({ error: { message: 'not faked' } }, 404);
}) as typeof fetch;
