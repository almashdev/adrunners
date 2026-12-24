// What the distributor did while the phone had no signal (twin of src/features/routes/queue.ts on the site): photos and notes
// wait on the phone and go in order. Pure logic with the disk passed in, so node --test runs it. The private link is never stored here.
export interface Waiting { id: string; route: string; at: number; kind: 'photo' | 'problem'; uri?: string; fields: Record<string, string>; error?: string }
export interface Disk { read: () => Promise<string | null>; write: (s: string) => Promise<void>; remove: (uri: string) => Promise<void> }
/** What one try came to. later: no signal or a busy server, keep it and stop. refused: the server said no, keep the words on the item. */
export type Sent = { done: true } | { later: true } | { refused: string };
export const KEEP_MS = 7 * 24 * 3600_000;

const isItem = (v: unknown): v is Waiting => {
  const o = v as Waiting | null;
  return !!o && typeof o === 'object' && typeof o.id === 'string' && typeof o.route === 'string' && typeof o.at === 'number' && (o.kind === 'photo' ? typeof o.uri === 'string' : o.kind === 'problem') && !!o.fields && typeof o.fields === 'object';
};

export function createQueue(disk: Disk, now: () => number = Date.now) {
  let items: Waiting[] | null = null, loading: Promise<Waiting[]> | null = null, saving: Promise<void> = Promise.resolve(), sending = false;
  const load = (): Promise<Waiting[]> => (items ? Promise.resolve(items) : (loading ??= (async () => {
    let list: unknown = null;
    try { list = JSON.parse((await disk.read()) ?? '[]'); } catch { /* a broken file starts empty */ }
    items = (Array.isArray(list) ? list : []).filter(isItem);
    for (const w of items.filter((x) => now() - x.at > KEEP_MS)) await drop(w.id);
    return items;
  })()));
  // one write after the other: the last state always wins on disk
  const save = (): Promise<void> => (saving = saving.then(() => disk.write(JSON.stringify(items ?? []))).catch(() => undefined));
  async function drop(id: string): Promise<void> {
    const list = items ?? (await load()), w = list.find((x) => x.id === id);
    if (!w) return;
    items = list.filter((x) => x.id !== id);
    await save();
    if (w.uri) await disk.remove(w.uri).catch(() => undefined);
  }
  return {
    drop,
    async add(w: Waiting): Promise<void> { const list = await load(); items = [...list.filter((x) => x.id !== w.id), w]; await save(); },
    async waiting(routes: string[]): Promise<Waiting[]> { return (await load()).filter((w) => routes.includes(w.route)).sort((a, b) => a.at - b.at); },
    /** Sends what waits for these routes, one at a time, and reads the list again after each: a photo taken meanwhile goes too. */
    async flush(routes: string[], send: (w: Waiting) => Promise<Sent>, each: (w: Waiting, s: Sent) => void | Promise<void>): Promise<'sent' | 'later' | 'busy'> {
      if (sending) return 'busy';
      sending = true;
      try {
        for (let w: Waiting | undefined; (w = (await this.waiting(routes)).find((x) => !x.error));) {
          const item = w, s = await send(item);
          if ('later' in s) { await each(item, s); return 'later'; }
          if ('done' in s) await drop(item.id);
          else { items = (items ?? []).map((x) => (x.id === item.id ? { ...x, error: s.refused } : x)); await save(); }
          await each(item, s);
        }
        return 'sent';
      } finally { sending = false; }
    }
  };
}
export type Queue = ReturnType<typeof createQueue>;

/** The server's answer to one item as the queue reads it. */
export function sentOf(status: number, error?: string): Sent {
  if (status === 200) return { done: true };
  if (status === 0 || status === 429 || status >= 500) return { later: true };
  return { refused: error || 'This did not send.' };
}
/** Photos a route needs for so many doors (copy of photosNeeded in src/features/routes/model.ts; tested against it). */
export const photosNeeded = (doors: number, s: { photos_min: number; photos_doors_each: number; photos_max: number }): number =>
  Math.min(Math.max(s.photos_min, Math.ceil(Math.max(0, doors) / Math.max(1, s.photos_doors_each)), 1), Math.max(1, s.photos_max));
