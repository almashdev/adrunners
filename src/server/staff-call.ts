import 'server-only';
import { requestHubCall } from '@almash/kit/comms';
import { env } from '@/lib/env';
import { Refusal } from './db';
import { door, type DoorStaff } from './staff';

/** Call on the shared line (r44 port, kit 0.1.4), shared by the site's Call button (src/server/actions/staff.ts) and the
 *  native app (POST /api/m/v1/staff/call): the call is placed in the Almash hub's browser phone from the shared number,
 *  never the staff member's own. The number is read here, on the server (Sales: only a lead they own); it never goes to the app. */
export async function lineCall(staff: DoorStaff, kind: string, id: string): Promise<{ ok: true; url: string } | { ok: false; message: string }> {
  if (!['lead', 'booking', 'call'].includes(kind) || !/^[0-9a-f-]{36}$/.test(id)) return { ok: false, message: 'Nothing to call.' };
  let t: { phone: string; name: string | null; about: { kind: string; id: string } };
  try { t = await door(staff, 'staff_read', 'call_target', { kind, id }) as typeof t; }
  catch (e) { return { ok: false, message: e instanceof Refusal ? e.message : 'That did not work. Try again.' }; }
  const k = env.bizKey;
  const r = await requestHubCall(env.hubInternalUrl && k.id && k.secret ? { base: env.hubInternalUrl, keyId: k.id, secret: k.secret } : null, { to: t.phone, staffId: staff.id, about: t.about, name: t.name });
  return r.ok ? { ok: true, url: r.url } : { ok: false, message: r.message };
}
