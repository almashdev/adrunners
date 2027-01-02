// Sign-out that survives a phone with no signal (security audit, finding 11). The token leaves its place in the Keychain at
// once, so the app is signed out, and waits in a short list until the server has ended it. Pure code: storage and sending
// are passed in (session.ts).
export interface Ending { kind: 'member' | 'staff' | 'investor'; token: string }
export interface EndingStore { read: () => Promise<string | null>; write: (v: string | null) => Promise<void> }
const KEEP = 10;

export function readEndings(raw: string | null): Ending[] {
  try {
    const v: unknown = JSON.parse(raw ?? '[]');
    return Array.isArray(v) ? v.filter((x): x is Ending => !!x && typeof x.token === 'string' && ['member', 'staff', 'investor'].includes(x.kind as string)).slice(-KEEP) : [];
  } catch { return []; }
}
export async function addEnding(store: EndingStore, e: Ending): Promise<void> {
  await store.write(JSON.stringify([...readEndings(await store.read()), e].slice(-KEEP)));
}
/** Sends each waiting sign-out. One leaves the list when the server ended it or no longer knows it; any other answer is tried again later. */
export async function flushEndings(store: EndingStore, send: (e: Ending) => Promise<{ ok: boolean; code?: string }>): Promise<number> {
  const list = readEndings(await store.read());
  if (!list.length) return 0;
  const gone = new Set<string>();
  for (const e of list) { const r = await send(e).catch(() => ({ ok: false, code: 'offline' })); if (r.ok || r.code === 'auth') gone.add(e.token); }
  const left = readEndings(await store.read()).filter((e) => !gone.has(e.token));
  await store.write(left.length ? JSON.stringify(left) : null);
  return left.length;
}
