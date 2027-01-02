import 'server-only';
import { storage } from '@/integrations/storage';
import { rpc } from './db';
import { small } from './routes';

interface Gone { id: string; kind: 'artwork' | 'photo' | 'document'; key: string }

/** The storage lets go of the files an Admin confirmed (0223). One it could not delete stays on the list and is tried again. */
export async function dropRemovedFiles(): Promise<number> {
  const list = await rpc<Gone[]>('files_removed_open'), store = list.length ? await storage() : null;
  if (!store) return 0;
  const gone: string[] = [];
  for (const f of list) {
    try { await store.delete(f.key); if (f.kind === 'photo') await store.delete(small(f.key)); gone.push(f.id); }
    catch (e) { console.error(`file ${f.id} was not deleted: ${e instanceof Error ? e.name : 'error'}`); }
  }
  if (gone.length) await rpc('files_removed_open', { p_gone: gone });
  return gone.length;
}
