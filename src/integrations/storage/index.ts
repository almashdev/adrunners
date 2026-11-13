import 'server-only';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { s3Store, safeKey, type Store } from '@almash/kit/storage';
import { env } from '@/lib/env';

// File storage. Owner rule: files live on the Almash server (data/storage/adrunners, mounted into the container as
// STORAGE_DIR), never in a public bucket; every file is served through the app after a permission check. The S3
// adapter of the kit is used instead when STORAGE_ENDPOINT is set. The memory store is for tests only.

/** Files on the server's own disk, under one folder. Keys are checked by the kit's safeKey before any path is built. */
export function diskStore(dir: string): Store {
  const root = path.resolve(dir);
  const at = (k: string) => { const p = path.join(root, safeKey(k)); if (!p.startsWith(root + path.sep)) throw new Error('unsafe storage key'); return p; };
  const TYPES: Record<string, string> = { '.png': 'image/png', '.jpg': 'image/jpeg', '.pdf': 'application/pdf' };
  return {
    async put(k, body) { const p = at(k); await fs.mkdir(path.dirname(p), { recursive: true, mode: 0o750 }); await fs.writeFile(p, body, { mode: 0o640, flag: 'wx' }); },
    async get(k) { try { const p = at(k); return { body: new Uint8Array(await fs.readFile(p)), contentType: TYPES[path.extname(p)] ?? 'application/octet-stream' }; } catch { return null; } },
    async delete(k) { await fs.rm(at(k), { force: true }); }
  };
}

let store: Promise<Store | null> | null = null;
export function storage(): Promise<Store | null> {
  store ??= (async () => {
    const endpoint = env.raw('STORAGE_ENDPOINT');
    if (endpoint && env.raw('STORAGE_BUCKET') && env.raw('STORAGE_ACCESS_KEY_ID') && env.raw('STORAGE_SECRET_ACCESS_KEY')) {
      return s3Store({ endpoint, bucket: env.raw('STORAGE_BUCKET'), accessKeyId: env.raw('STORAGE_ACCESS_KEY_ID'), secretAccessKey: env.raw('STORAGE_SECRET_ACCESS_KEY'), region: env.raw('STORAGE_REGION') || undefined });
    }
    if (env.raw('STORAGE_DIR')) return diskStore(env.raw('STORAGE_DIR'));
    if (!env.isProduction && env.raw('STORAGE_PROVIDER') === 'memory') return new (await import('@almash/kit/storage')).MemoryStore();
    return null;
  })();
  return store;
}
