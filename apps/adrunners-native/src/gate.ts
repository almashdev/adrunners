// Watching the API's answers for two things that close a door (gate.test.ts): this version is too old, or a session ended.
type Fetch = (url: string, init: { method: string; headers: Record<string, string>; body?: string }) => Promise<{ status: number; json: () => Promise<unknown> }>;

let old = false;
const subs = new Set<() => void>();
/** True once the site said this version is too old. */
export const gate = { get: () => old, set: (v: boolean) => { if (v !== old) { old = v; subs.forEach((f) => f()); } }, on: (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; } };
/** Does the site ask for a newer build than this one? */
export const tooOld = (min: unknown, build: number): boolean => typeof min === 'number' && Number.isFinite(min) && build < min;

/** Calls that start a session: a refusal there says nothing about the one this phone holds. */
const STARTS = /\/(sign-in|confirm|session|password)$/;
export function watchAnswers(f: Fetch, o: { held: () => Promise<string | null>; ended: () => Promise<void> | void; old: () => void }): Fetch {
  return async (url, init) => {
    const r = await f(url, init);
    const sent = init.headers.authorization;
    return { status: r.status, json: async () => {
      const j = (await r.json()) as { ok?: boolean; code?: string } | null;
      if (j && j.ok === false) {
        if (j.code === 'update_app') o.old();
        // only the session that sent this call ends: one that signed in again meanwhile stays
        if (j.code === 'auth' && sent && !STARTS.test(url.split('?')[0]!)) { const now = await o.held(); if (now && sent === `Bearer ${now}`) await o.ended(); }
      }
      return j;
    } };
  };
}
