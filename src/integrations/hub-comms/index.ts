import 'server-only';
import { env } from '@/lib/env';
import { hubAsk, hubPost } from '@/server/staff';

// The shared phone line, through the Almash hub's gateway. This app holds no phone key and no number of its own:
// it asks the hub which number is the shared line (blank until the hub has one), and it sends a text by a signed call.
// The hub applies quiet hours and STOP for every business. HUB_COMMS=fake (never in production) takes every text.
export interface TextOut { id: string; to: string; body: string; kind: string }
export type TextResult = { ok: true; providerId: string } | { ok: false; error: string; final: boolean };
export interface HubComms { line(): Promise<string | null>; text(t: TextOut): Promise<TextResult> }

const real: HubComms = {
  /** The shared number as the hub shows it, '' when the hub has none yet, null when the hub did not answer. */
  async line() {
    const r = (await hubPost('/internal/v1/comms/line', { business: 'adrunners' })) as { data?: { number?: string | null } } | null;
    return r?.data ? String(r.data.number ?? '') : null;
  },
  async text(t) {
    const got = await hubAsk('/internal/v1/comms/text', { to: t.to, body: t.body, kind: t.kind, idempotency_key: `adrunners:${t.id}` });
    // 409 and 422: the hub decided (STOP, not a phone number). Asking again changes nothing; only quiet hours end.
    if (got?.status === 409 || got?.status === 422) {
      const b = got.body as { message?: unknown; error?: { message?: unknown } | string } | null;
      const said = String(b?.message ?? (typeof b?.error === 'object' ? b.error?.message : b?.error) ?? 'no reason given').slice(0, 120), quiet = /quiet hours/i.test(said);
      return { ok: false, error: `The hub refused the text: ${quiet ? 'quiet_hours' : said}`, final: !quiet };
    }
    const r = (got && got.status < 300 ? got.body : null) as { data?: { id?: string; refused?: string } } | null;
    if (!r?.data) return { ok: false, error: 'The hub did not take the text', final: false };
    if (r.data.refused) return { ok: false, error: `The hub refused the text: ${String(r.data.refused).slice(0, 120)}`, final: r.data.refused !== 'quiet_hours' };
    return r.data.id ? { ok: true, providerId: String(r.data.id) } : { ok: false, error: 'The hub sent no id', final: false };
  }
};

let chosen: Promise<HubComms> | null = null;
export function hubComms(): Promise<HubComms> {
  chosen ??= (async () => (!env.isProduction && env.raw('HUB_COMMS') === 'fake' ? new (await import('./fake')).FakeHubComms() : real))();
  return chosen;
}
