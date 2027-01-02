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
// The next three are copies of src/features/routes/model.ts; tested against it.
/** "2027:01:02 14:03:11" with "-05:00", or in the phone's own time when the camera wrote no zone (copy of photoTime in src/features/routes/photo-facts.ts). */
export function photoTime(text: string | undefined, zone?: string): string | undefined {
  const m = /^(\d{4}):(\d\d):(\d\d) (\d\d):(\d\d):(\d\d)/.exec(text ?? '');
  if (!m) return undefined;
  const local = `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6]}`, d = new Date(/^[+-]\d\d:\d\d$/.test(zone ?? '') ? local + zone : local);
  return Number.isNaN(d.getTime()) ? undefined : d.toISOString();
}
/** The most photos picked at once. */
export const PICK_MOST = 30;
const HOUR = 3600_000;
/** The open route a picked photo belongs to: the one it was picked on, or the one that had begun when it was taken. Null: taken before any of them. */
export function routeOfPhoto(takenAt: string | undefined, chosen: string, routes: Array<{ id: string; status: string; started_at: string | null }>): string | null {
  const t = takenAt ? Date.parse(takenAt) : NaN;
  if (Number.isNaN(t)) return chosen;
  const begun = routes.filter((r) => (r.status === 'started' || r.status === 'sent_back') && r.started_at && t >= Date.parse(r.started_at) - HOUR);
  return begun.some((r) => r.id === chosen) ? chosen : begun.sort((a, b) => Date.parse(b.started_at!) - Date.parse(a.started_at!))[0]?.id ?? null;
}
/** What to say after photos were picked. */
export function pickedWords(n: { here: number; other: number; early: number; bad: number; over: number }): string | null {
  const c = (x: number) => `${x} ${x === 1 ? 'photo' : 'photos'}`;
  return [n.here && `${c(n.here)} added.`, n.other && `${c(n.other)} went to your other open route, by the time they were taken.`, n.early && `${c(n.early)} left out: taken before you started.`,
    n.bad && `${c(n.bad)} could not be read.`, n.over && `${PICK_MOST} at once is the most. Add the other ${n.over} next.`].filter(Boolean).join(' ') || null;
}
/** Photos a route needs for so many doors (copy of photosNeeded in src/features/routes/model.ts; tested against it). */
export const photosNeeded = (doors: number, s: { photos_min: number; photos_doors_each: number; photos_max: number }): number =>
  Math.min(Math.max(s.photos_min, Math.ceil(Math.max(0, doors) / Math.max(1, s.photos_doors_each)), 1), Math.max(1, s.photos_max));
