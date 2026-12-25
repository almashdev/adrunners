import 'server-only';
import { storeOnce, type Rpc } from '@almash/kit/uploads/server';
import type { FnName } from '@/lib/db/types';
import { rpc } from './db';

const call: Rpc = <T,>(fn: string, args: Record<string, unknown>) => rpc<T>(fn as FnName, args);
type No = { ok: false; status: number; message: string };
class Stop extends Error { constructor(readonly answer: No) { super('refused'); } }

/** Runs a save once for the key the device sent with it (kit uploads): a retry after a lost answer gets the first answer back.
 *  A refusal stores nothing, so the same key may try again. `owner` is the signed-in person, never something the request says. */
export async function once<T extends { ok: true }>(owner: string, place: string, key: string | null, store: () => Promise<T | No>): Promise<T | No> {
  try {
    const r = await storeOnce(call, { owner, place, key }, async () => { const a = await store(); if (!a.ok) throw new Stop(a); return a as T & Record<string, unknown>; });
    return r.ok ? r.answer : { ok: false, status: 503, message: 'This is still being saved. Try again in a moment.' };
  } catch (e) { if (e instanceof Stop) return e.answer; throw e; }
}
