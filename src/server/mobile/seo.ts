import { cleanLead } from '@almash/kit/track';
import { readPlaceLead } from '@/features/mobile/routes-seo';
import { setting } from '@/lib/site-types';
import { queue } from '../capture';
import { Refusal, rpc } from '../db';
import { readJson } from '../request';
import { seoPage } from '../seo-pages';
import { siteDataFresh } from '../site';
import type { MobileModule } from './ctx';

// REQ-094 native app, seo area. Routes: src/features/mobile/routes-seo.ts. The pages are built in pages/seo.ts.
// POST /seo/place-lead is the website's place lead form (kind place_lead of src/server/capture.ts) with the same database call
// and the same two emails. The phone has no Turnstile; the route's own limit per address stands in, and the place and the service
// are read from the database here, never taken from the phone as text.
export const seoModule: MobileModule = async (ctx) => {
  switch (`${ctx.route.method} ${ctx.route.path}`) {
    case 'POST /seo/place-lead': {
      const body = readPlaceLead(await readJson(ctx.req));
      if (!body.ok) return ctx.fail(body.message, 'bad_request', 400);
      const v = body.v;
      const page = await seoPage(v.service, v.place);
      if (!page || page.redirect) return ctx.fail('That place was not found.', 'not_found', 404);
      const place = page.place?.name ?? page.area.name, service = page.term.name;
      const lead = cleanLead({ name: v.name, email: v.email, message: `Asked for a run in ${place} (${service}).`, consent_marketing: v.consent });
      if (!lead.ok) return ctx.fail(lead.message, 'bad_request', 400);
      const site = await siteDataFresh();
      try {
        const out = await rpc<{ lead_id: string; repeat: boolean }>('capture', { p: {
          kind: 'place_lead', name: v.name, business_name: v.business || undefined, email: lead.lead.email, phone: lead.lead.phone, message: lead.lead.message,
          service, consent_marketing: lead.lead.consent_marketing, path: `/distribution/${v.service}/${v.place}`, source: 'app', config: {}, form_data: { service } } });
        if (!out.repeat) {
          if (lead.lead.email) await queue('advertiser_enquiry_received', lead.lead.email, { name: v.name, reply_promise: setting(site, 'reply_promise') }, site, `enq:${out.lead_id}`);
          const staffTo = await rpc<string>('setting_text', { p_key: 'staff_alert_email' });
          if (staffTo) await queue('staff_lead_new', staffTo, { url: `${ctx.origin}/staff/leads` }, site, `stafflead:${out.lead_id}`);
        }
        return ctx.ok({ message: `Thanks. We will write to you when a run opens in ${place}.` });
      } catch (e) {
        if (e instanceof Refusal) return ctx.fail(e.message, 'refused', 409);
        return ctx.fail('We could not save that just now. Try again in a moment.', 'refused', 503);
      }
    }
    default: return null;
  }
};
