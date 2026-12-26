import 'server-only';
import { cache } from 'react';
import { blogTick, aiAsk, syncSeedTexts, type BlogStore, type Post, type PostStatus } from '@almash/kit/blog';
import { aiAvailable } from '@almash/kit/ai';
import { aiSpend } from './ai-spend';
import { rpc } from './db';
import { env } from '@/lib/env';
import { NOTES } from '@/features/notes/config';
import { NOTE_SEEDS } from '@/features/notes/seeds';

// REQ-085: the quiet blog's reads and writes. The database functions are for the server only (migration 0062).
type Row = Record<string, unknown>;
const toPost = (r: Row): Post => ({
  slug: String(r.slug), title: String(r.title), description: String(r.description), bodyMd: String(r.body_md), topicId: String(r.topic_id), personaId: String(r.persona_id),
  tags: (r.tags as string[]) ?? [], status: r.status as PostStatus, links: (r.links as string[]) ?? [], publishedAt: r.published_at ? new Date(r.published_at as string).toISOString() : null,
  updatedAt: new Date(r.updated_at as string).toISOString(), source: r.source as Post['source']
});

export const notesStore: BlogStore = {
  async list(o) { return (await rpc<Row[]>('note_list')).map(toPost).filter((p) => !o?.status || p.status === o.status); },
  async get(slug) { const r = await rpc<Row | null>('note_get', { p_slug: slug }); return r ? toPost(r) : null; },
  async save(p) {
    await rpc('note_save', { p: { slug: p.slug, title: p.title, description: p.description, body_md: p.bodyMd, topic_id: p.topicId, persona_id: p.personaId, tags: [...p.tags], status: p.status,
      links: [...p.links], published_at: p.publishedAt, source: p.source } });
  }
};

export const publishedNotes = cache(() => notesStore.list({ status: 'published' }).catch(() => [] as Post[]));
export const publishedNote = cache(async (slug: string) => { const p = /^[a-z0-9][a-z0-9-]{1,119}$/.test(slug) ? await notesStore.get(slug).catch(() => null) : null; return p?.status === 'published' ? p : null; });

let running = false;
// A topic that did not pass is left alone for 30 days and the next one gets its turn, at most 3 tries a day: without this the first
// hard topic was tried again every hour. Kept in memory: a new release may try once more.
const REST = 30 * 86_400_000, DAY = 86_400_000, A_DAY = 3;
const rested = new Map<string, number>();
let tries: number[] = [], trouble: string | null = null;
/** The topics that may be written now; none once the day's tries are used. */
export function openTopics<T extends { id: string }>(topics: readonly T[], failed: ReadonlyMap<string, number>, used: readonly number[], now: number): T[] {
  return used.filter((t) => t > now - DAY).length >= A_DAY ? [] : topics.filter((t) => (failed.get(t.id) ?? 0) <= now - REST);
}
/** The notes job: new seed posts at once, then one model-written post when the cadence allows. The model is slow, so the write runs in the
 *  background and never overlaps itself; the tick returns after the seeds. What went wrong in the background is said by the next run. */
export async function runNotes(): Promise<{ seeded: number; writing: boolean }> {
  const said = trouble;
  trouble = null;
  if (said) throw new Error(`The last note was not written: ${said}`);
  const seeded = await syncSeedTexts(notesStore, NOTE_SEEDS);
  if (!aiAvailable(process.env) || running) return { seeded, writing: running };
  const now = Date.now(), topics = openTopics(NOTES.topics, rested, tries, now);
  if (!topics.length) return { seeded, writing: false };
  running = true;
  void blogTick({ cfg: { ...NOTES, topics }, store: notesStore, seeds: {}, ask: aiAsk(process.env, { spend: aiSpend }) }).then(({ write: w }) => {
    if (w.done === 'failed') tries = [...tries.filter((t) => t > now - DAY), now];
    // the words did not pass: the topic rests. A model that is busy, or paused for the month, says nothing about the topic and is no fault
    if (w.done === 'failed' && !w.message) rested.set(w.topicId, now);
    if (w.done === 'failed' && /refused|No AI is set up/.test(w.message ?? '')) trouble = w.message!;
    if (w.done === 'error') trouble = w.message;
  }).finally(() => { running = false; });
  return { seeded, writing: true };
}
