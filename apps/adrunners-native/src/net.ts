// Is the phone reaching the site? No extra package: every API answer says so (src/session.ts wraps the transport). While it
// is not, one small read a few seconds apart finds out when it is back, and open screens load again.
type Fetch = (url: string, init: { method: string; headers: Record<string, string>; body?: string; signal?: AbortSignal }) => Promise<{ status: number; json: () => Promise<unknown> }>;

let offline = false;
const subs = new Set<() => void>();
const backs = new Set<() => void>();
export const isOffline = (): boolean => offline;
export const onNet = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
/** Runs when the connection comes back. */
export const onBack = (f: () => void) => { backs.add(f); return () => { backs.delete(f); }; };
export function setOffline(v: boolean): void {
  if (v === offline) return;
  offline = v;
  subs.forEach((f) => f());
  if (!v) backs.forEach((f) => f());
}

export const TIMEOUT_MS = 20_000;
/** The phone's fetch with a time limit and, for reads, one more try: a dead spot in a lift should not end in an error. A write is
 *  never sent twice. Throws when the site cannot be reached, which the API client says as "No connection". */
export function steadyFetch(f: Fetch, o: { timeout?: number; pause?: number } = {}): Fetch {
  const once: Fetch = async (url, init) => {
    const stop = new AbortController();
    const t = setTimeout(() => stop.abort(), o.timeout ?? TIMEOUT_MS);
    try { return await f(url, { ...init, signal: stop.signal }); } finally { clearTimeout(t); }
  };
  return async (url, init) => {
    try { const r = await once(url, init); setOffline(false); return r; } catch (e) {
      if (init.method === 'GET') {
        await new Promise((r) => setTimeout(r, o.pause ?? 700));
        try { const r = await once(url, init); setOffline(false); return r; } catch { /* still away */ }
      }
      setOffline(true);
      throw e;
    }
  };
}
