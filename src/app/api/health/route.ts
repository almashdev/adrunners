import { checkSchema, health } from '@almash/kit/platform';
import { SCHEMA_MARKER } from '@/lib/schema-marker';
import { rpc } from '@/server/db';
import { json } from '@/server/request';

export const dynamic = 'force-dynamic';
// 200 when the database answers and its schema is the one this build was made for; 503 otherwise. No secrets.
export async function GET() {
  let dbSchema: number | null = null;
  const report = await health([
    { name: 'database', run: async () => { dbSchema = (await rpc<{ schema: number }>('health')).schema; return true; } },
    { name: 'schema', run: async () => { const c = checkSchema(Number(SCHEMA_MARKER), dbSchema); return c.ok ? true : { ok: false, note: c.message }; } }
  ], process.env.APP_VERSION ?? 'dev');
  return json({ ...report, biz: 'adrunners', schema: SCHEMA_MARKER, db_schema: dbSchema === null ? null : String(dbSchema).padStart(4, '0') }, report.ok ? 200 : 503);
}
