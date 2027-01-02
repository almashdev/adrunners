import 'server-only';
import { ApiFailure, APPROVAL_ACTIONS, bridgeFailure, callStepsRoute, createInternalHandler, parseApprovalAction, parseDoorCall, healthPayload, MAX_NOTE_CHARS, MemoryIdempotency, once, REQUIRED_ACTIONS, type Route, type RouteContext } from '@almash/kit/internal';
import { textStopsRoute } from '@almash/kit/comms';
import { env, SLUG } from '@/lib/env';
import { SCHEMA_MARKER } from '@/lib/schema-marker';
import { rpc, Refusal } from './db';
import { liveMap } from './live-map';
import { HUB_ROLE_MAP, hubKeys, ROLE_LABEL, ROLES } from './staff';

// Internal API v1 for the Almash hub (kit internal: signature, actor, rate limit, envelope). The reads are the views
// of schema internal_api, one page per call. No payments yet in R1, so the money reads answer with zeros.

const idempotency = new MemoryIdempotency();
const offset = (c: string | null): number => { const n = c ? Number(Buffer.from(c, 'base64url').toString('utf8')) : 0; return Number.isInteger(n) && n >= 0 ? n : 0; };
const list = (view: string, filter: (ctx: RouteContext) => Record<string, unknown> = () => ({})): Route => ({
  async handle(ctx) {
    const off = offset(ctx.cursor);
    const { rows } = await rpc<{ rows: unknown[] }>('internal_list', { p_view: view, p_limit: ctx.limit, p_offset: off, p: filter(ctx) });
    const more = rows.length > ctx.limit;
    return { data: rows.slice(0, ctx.limit), next_cursor: more ? Buffer.from(String(off + ctx.limit)).toString('base64url') : null };
  }
});
const pad = (n: number) => String(n).padStart(4, '0');
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const zeroMoney = { currency: 'CAD', gross_cents: 0, refunds_cents: 0, fees_cents: 0, net_cents: 0, payouts_cents: 0, outstanding_cents: 0, orders_count: 0, average_order_cents: 0, by_method: {} };
const day = (v: string | null): string => { if (!v || !/^\d{4}-\d{2}-\d{2}$/.test(v)) throw new ApiFailure(400, 'bad_request', 'from and to are days: YYYY-MM-DD.'); return v; };

const routes: Record<string, Route> = {
  'GET /health': { async handle() {
    const h = await rpc<{ schema: number }>('health');
    return { data: healthPayload({ slug: SLUG, version: env.raw('APP_VERSION') || 'dev', schema: SCHEMA_MARKER, dbSchema: pad(h.schema) }) };
  } },
  'GET /meta': { async handle() {
    return { data: {
      biz: SLUG, name: 'AdRunners',
      roles: ROLES.map((r) => ({ role: r, label: ROLE_LABEL[r], description: `${ROLE_LABEL[r]} staff`, is_admin: r === 'admin', functions: [r] })),
      order_kinds: ['slot_booking'], lead_statuses: ['new', 'contacted', 'won', 'lost', 'spam'],
      order_statuses: ['requested', 'quoted', 'booked', 'artwork_ok', 'printed', 'delivered', 'cancelled'],
      actions: [...REQUIRED_ACTIONS, ...APPROVAL_ACTIONS].map((a) => ({ action: a, target_kind: a.split('.')[0] === 'order' ? 'order' : a.split('.')[0], roles: ['admin', 'sales', 'ops'], money: false })),
      metrics: ['leads_new', 'todos_open', 'alerts_open', 'slot_requests_open', 'slots_sold', 'runs_due']
    } };
  } },
  'GET /changes': { async handle() {
    const [todos, alerts, activity, counts, approvals] = await Promise.all([
      rpc<{ rows: unknown[] }>('internal_list', { p_view: 'todos', p_limit: 50, p_offset: 0, p: { status: 'open' } }),
      rpc<{ rows: unknown[] }>('internal_list', { p_view: 'alerts', p_limit: 50, p_offset: 0, p: { open: '1' } }),
      rpc<{ rows: unknown[] }>('internal_list', { p_view: 'activity', p_limit: 50, p_offset: 0, p: {} }),
      rpc<Record<string, number>>('internal_counts'),
      rpc<unknown[]>('internal_approvals')
    ]);
    return { data: { todos: todos.rows.slice(0, 50), alerts: alerts.rows.slice(0, 50), activity: activity.rows.slice(0, 50), counts, approvals } };
  } },
  'GET /todos': list('todos', (c) => ({ status: c.url.searchParams.get('status') ?? undefined })),
  'GET /alerts': list('alerts', (c) => ({ open: c.url.searchParams.get('open') ?? undefined })),
  'GET /activity': list('activity'),
  // r44 port (0021): a Sales actor reads their own leads and the open pool, never another person's
  // the hub's map of every business: places, pages and what was asked for only (kit live-map), for an administrator there
  'GET /live-map': { actor: true, roles: ['admin'], async handle() { return { data: await liveMap.read(null) }; } },
  'GET /leads': list('leads', (c) => ({ status: c.url.searchParams.get('status') ?? undefined, ...(c.actor?.role === 'sales' ? { only_owner: c.actor.staff_id } : {}) })),
  'GET /orders': list('orders', (c) => ({ status: c.url.searchParams.get('status') ?? undefined })),
  'GET /staff': list('staff'),
  'GET /customers/changes': list('customer_changes', (c) => ({ since: c.url.searchParams.get('since') ?? undefined })),
  'GET /customers/lookup': { actor: true, async handle(ctx) {
    const q = ctx.url.searchParams;
    const found = await rpc<unknown>('internal_customer', { p: { id: q.get('id') ?? undefined, email: q.get('email') ?? undefined, phone: q.get('phone') ?? undefined } });
    if (!found) throw new ApiFailure(404, 'not_found', 'No customer matches.');
    return { data: found };
  } },
  'GET /money/summary': { actor: true, roles: ['admin', 'finance'], async handle(ctx) { day(ctx.url.searchParams.get('from')); day(ctx.url.searchParams.get('to')); return { data: zeroMoney }; } },
  'GET /money/days': { async handle(ctx) {
    const from = new Date(`${day(ctx.url.searchParams.get('from'))}T00:00:00Z`), to = new Date(`${day(ctx.url.searchParams.get('to'))}T00:00:00Z`);
    const days: unknown[] = [];
    for (let d = from; d <= to && days.length < 400; d = new Date(d.getTime() + 86_400_000)) days.push({ day: d.toISOString().slice(0, 10), ...zeroMoney });
    return { data: days };
  } },
  // The hub forwards each call and text of the shared line that belongs to a number this business knows.
  // the whole list of numbers on STOP from the shared line: their marketing email stops too (0143, almash REQ-132)
  'POST /comms/stops': textStopsRoute((numbers) => rpc('text_stops_set', { p_numbers: numbers })),
  'POST /comms/events': { async handle(ctx) {
    const b = ctx.body as { events?: unknown } | null;
    const events = Array.isArray(b?.events) ? b.events.slice(0, 50) : null;
    if (!events) throw new ApiFailure(400, 'bad_request', 'events is required.');
    let taken = 0;
    for (const e of events) {
      try { await rpc('phone_event', { p: e as Record<string, unknown> }); taken++; }
      catch (err) { if (!(err instanceof Refusal)) throw err; }
    }
    return { data: { ok: true, taken, refused: events.length - taken } };
  } },
  // what was agreed in a call on the shared line becomes the work of the agent who has that person (kit internal/call-steps.ts, 0196)
  'POST /calls/steps': callStepsRoute((steps) => rpc('_agent_call_steps', { p: steps })),
  // the hub's word on a person: role, name, and active or ended (hub push.ts)
  'POST /staff/sync': { async handle(ctx) {
    const b = ctx.body as { staff_id?: unknown; email?: unknown; name?: unknown; role?: unknown; status?: unknown } | null;
    if (typeof b?.staff_id !== 'string' || !UUID.test(b.staff_id) || (b.status !== 'active' && b.status !== 'ended')) throw new ApiFailure(400, 'bad_request', 'staff_id and status are required.');
    const word = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : null);
    return { data: await rpc('staff_sync', { p: { staff_id: b.staff_id, status: b.status, role: HUB_ROLE_MAP[word(b.role, 40) ?? ''] ?? null, name: word(b.name, 120), email: word(b.email, 254) } }) };
  } },
  'POST /staff/revoke': { async handle(ctx) {
    const { sid, staff_id } = (ctx.body ?? {}) as { sid?: unknown; staff_id?: unknown };
    if (typeof staff_id === 'string' && UUID.test(staff_id)) { await rpc('staff_revoke', { p_staff: staff_id }); return { data: { ok: true } }; }
    if (typeof sid !== 'string' || !sid || sid.length > 100) throw new ApiFailure(400, 'bad_request', 'sid or staff_id is required.');
    await rpc('session_revoke', { p_sid: sid, p_reason: 'hub' });
    return { data: { ok: true } };
  } },
  // the hub's admin bridge (kit internal/bridge.ts): approvals, and this business's own door for the names it lists
  'GET /approvals': { actor: true, async handle() { return { data: await rpc<unknown[]>('internal_approvals') }; } },
  'GET /door/catalog': { actor: true, async handle() { return { data: await rpc<unknown[]>('hub_catalog') }; } },
  'POST /door': { actor: true, async handle(ctx) {
    const d = parseDoorCall(ctx.body);
    const run = async () => {
      try { return await rpc('hub_door', { p_staff: ctx.actor!.staff_id, p_call: d.call, p_name: d.name, p: d.params, p_request: ctx.requestId }); }
      catch (e) { if (e instanceof Refusal) throw bridgeFailure(undefined, e.message); throw e; }
    };
    return { data: d.call.endsWith('_do') ? await once(idempotency, ctx.idempotencyKey, run) : await run() };
  } },
  'POST /actions': { actor: true, roles: ['admin', 'sales', 'ops'], async handle(ctx) {
    const b = ctx.body as { action?: string; target?: { id?: string }; params?: Record<string, unknown> } | null;
    const ap = parseApprovalAction(b);
    if (ap) {
      return { data: await once(idempotency, ctx.idempotencyKey, async () => {
        try { return await rpc('internal_approval_decide', { p_staff: ctx.actor!.staff_id, p_id: ap.id, p_approve: ap.approve, p_reason: ap.reason, p_request: ctx.requestId }); }
        catch (e) { if (e instanceof Refusal) throw bridgeFailure(undefined, e.message); throw e; }
      }) };
    }
    const data = await once(idempotency, ctx.idempotencyKey, async () => {
      if (!b?.action || !(REQUIRED_ACTIONS as readonly string[]).includes(b.action) || typeof b.target?.id !== 'string') throw new ApiFailure(400, 'bad_request', 'Unknown action or target.');
      if (typeof b.params?.note === 'string' && b.params.note.length > MAX_NOTE_CHARS) throw new ApiFailure(422, 'too_long', 'The note is too long.');
      try { return await rpc('hub_action', { p_action: b.action, p_id: b.target.id, p: b.params ?? {}, p_staff: ctx.actor!.staff_id }); }
      catch (e) { if (e instanceof Refusal) throw new ApiFailure(422, 'refused', e.message); throw e; }
    });
    return { data };
  } }
};

let handler: ((req: Request) => Promise<Response>) | null = null;
export function internalApi(req: Request): Promise<Response> {
  // INTERNAL_API_HOSTS (comma separated) names the hostnames the hub calls; on any other hostname this API is 404.
  const allowed = env.raw('INTERNAL_API_HOSTS').split(',').map((h) => h.trim().toLowerCase()).filter(Boolean);
  const host = (req.headers.get('x-forwarded-host') ?? req.headers.get('host') ?? '').toLowerCase();
  if (allowed.length && !allowed.includes(host)) return Promise.resolve(new Response('Not found', { status: 404 }));
  handler ??= createInternalHandler({ slug: SLUG, schemaMarker: SCHEMA_MARKER, keys: env.hubKeys, hubKeys: hubKeys(), routes });
  return handler(req);
}
