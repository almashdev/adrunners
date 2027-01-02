import 'server-only';
import { HOLD } from '@/features/chat/topics';
import { browseWords, codeThenAi, matching, siteAnswer, visitorAction, type BrandChat, type ChatTool, type StaffDb, type VisitorDeps } from '@almash/kit/chat';
import { sharedRead } from '@almash/kit/db';
import { cleanLead } from '@almash/kit/track';
import { env } from '@/lib/env';
import { setting } from '@/lib/site-types';
import { longDate, queue } from './capture';
import { rpc } from './db';
import { siteData } from './site';
import { siteAi } from '@/server/site-ai';

// Live chat on the site (kit chat, migration 0052). The assistant runs in plain code (kit rulesAgent, REQ-086), then on the website's AI (REQ-142). It answers
// from the facts below and the open runs the site shows, never states a price (the calculator and the pricing page do),
// and hands over to a person for anything else. A chat that leaves contact details becomes a lead, the same way the
// contact form does.
type J = Record<string, unknown>;

export const chatDb = {
  open: (p: J) => rpc<J>('chat_open', { p }),
  poll: (token: string, after: number) => rpc<J>('chat_poll', { p_token: token, p_after: after }),
  typing: (token: string) => rpc<boolean>('chat_typing', { p_token: token }),
  visitorMessage: (token: string, body: string) => rpc<J>('chat_visitor_message', { p_token: token, p_body: body }),
  aiReply: (token: string, p: J) => rpc<J>('chat_ai_reply', { p_token: token, p }),
  handoff: (token: string, reason: string, message?: string) => rpc<J>('chat_handoff', { p_token: token, p_reason: reason, p_message: message }),
  contact: (token: string, p: J) => rpc<J>('chat_contact', { p_token: token, p }),
  staffNote: (token: string, note: string) => rpc<J>('chat_staff_note', { p_token: token, p_note: note }),
  taste: (token: string, p: J) => rpc<J>('chat_taste_set', { p_token: token, p })
};
export const staffDb: StaffDb = {
  inbox: (by, p) => rpc<J>('chat_inbox', { p_by: by, p }),
  counts: (by) => rpc<J>('chat_counts', { p_by: by }),
  thread: (by, p) => rpc<J>('chat_thread', { p_by: by, p }),
  act: (by, action, p) => rpc<J>('chat_staff_do', { p_by: by, p_action: action, p }),
  // the visitor has left the page: the answer goes to the email they gave, once per ten minutes (REQ-035)
  away: async (m) => queue('advertiser_chat_reply', m.email, { name: m.name ?? '', message: m.body }, await siteData(), m.once)
};

const runs: ChatTool = {
  description: 'Lists the areas with open run dates and how many slots are open on each. No args.',
  async run() {
    const site = await siteData();
    const list = site.areas.map((a) => {
      const open = a.runs.filter((r) => r.open_slots > 0).slice(0, 3);
      return open.length ? `${a.name}: ${open.map((r) => `${longDate(r.run_date)} (${r.open_slots} open)`).join(', ')}` : `${a.name}: no open run date yet`;
    });
    return { ok: true, note: list.join('; ') || 'No areas are listed yet.' };
  }
};

/** One step of the visitor's chat. `auth` is the person signed in on this request, from the session and never from the browser. A chat that an advertiser
 *  wrote opens for that advertiser only: for anybody else its key is no key (app.chat_mine, 0189), and their first words start a chat of their own.
 *  The database puts the name and address of a signed-in advertiser on the chat, so what the browser says about them is left out. */
export async function visitorStep(body: J, auth: string | null, deps: () => Promise<VisitorDeps> = visitorDeps): Promise<J> {
  const mine = (token: string) => rpc<boolean>('chat_mine', { p_token: token, p_auth: auth });
  let b: J = auth ? { ...body, name: undefined, email: undefined } : body;
  // they are known: only a phone number is news
  if (auth && b.action === 'contact' && !b.phone) b = { ...b, action: 'poll' };
  try {
    if (b.action !== 'hello' && typeof b.token === 'string' && /^[0-9a-f]{64}$/.test(b.token) && !(await mine(b.token))) b = { ...b, token: undefined };
    const out = await visitorAction(await deps(), b);
    if (auth && b.action === 'open' && typeof out.token === 'string') await mine(out.token);
    return out;
  } catch { return { ok: false, error: 'server' }; }
}

export async function adrunnersChat(): Promise<BrandChat> {
  // `known`: what our team tells advertisers, one list for the agents and this assistant (0196)
  const [site, known] = await Promise.all([siteData(), sharedRead('site_knowledge', () => rpc<NonNullable<BrandChat['known']>>('site_knowledge'))]);
  const areas = site.areas.map((a) => a.name);
  const types = site.slot_types.map((t) => t.name);
  const phone = setting(site, 'phone');
  return {
    brand: 'AdRunners',
    emailOnly: !phone,   // no phone line yet: a number is no use to us, so only an email is asked for
    about: 'the assistant in the live chat of AdRunners, which sells door hanger and flyer ad slots to local businesses and prints and delivers them by area.',
    facts: () => [
      `Areas we deliver to: ${areas.join(', ') || 'listed on the Areas page (/areas)'}.`,
      `Slot types: ${types.join(', ') || 'door hangers and flyers'}.`,
      'Prices: never state a price. The calculator on the home page and the Pricing page (/pricing) give the price for an area, a slot and a quantity.',
      'How it works: pick an area and a run date, send the artwork, approve the proof, pay, and we print and deliver. The steps are on /how-it-works.',
      'A slot request is sent from the Request page (/request); the team replies with a quote.',
      phone ? `A person can also be reached on the shared phone line, ${phone}.` : 'A person replies in the chat or by email.'
    ].join('\n'),
    known,
    allowed: () => ({ cents: [], percents: [] }),
    neverSay: ['guarantee', 'discount', 'free'],
    // Instant reply (REQ-103): a problem or payment question reads a fixed answer at once, then a person replies.
    hold: HOLD,
    tools: { runs },
    // the areas as cards, with the next open run (REQ-136). No price: the calculator gives it.
    async items({ text, passed }) {
      const words = browseWords(text);
      if (!words || /\b(price|prices|pricing|costs?|how much|rates?|quote)\b/i.test(text)) return null;
      const rest = words.filter((w) => !['area', 'neighbourhood', 'city', 'run', 'date', 'open', 'slot', 'deliver', 'flyer', 'door', 'hanger', 'next'].includes(w));
      if (words.length && !rest.length && !/\b(areas?|neighbou?rhoods?|cit(y|ies)|runs?|dates?|slots?|deliver)\b/i.test(text)) return null;   // "do you have door hangers" asks for no area
      const cards = (rest.length ? matching(site.areas, rest, (a) => a.name) : site.areas).map((a) => {
        const next = a.runs.find((r) => r.open_slots > 0);
        return { id: a.slug, name: a.name, meta: next ? `Next run ${longDate(next.run_date)}, ${next.open_slots} open` : 'No open run date yet', href: `/areas/${a.slug}` };
      });
      const left = cards.filter((c) => !passed.includes(c.id));
      return cards.length ? { cards: left.length ? left : cards, reply: 'We deliver to these areas. View shows the map and the run dates, or ask us about one.' } : null;
    },
    faqs: [
      { topic: 'pricing', test: /\b(price|prices|pricing|cost|how much|rates?|quote)\b/, reply: () => 'The calculator on our home page and the Pricing page, at /pricing, give the price for your area, slot and quantity. Send a slot request at /request and the team replies with a quote.' },
      { topic: 'areas', test: /\b(areas?|where do you deliver|neighbourhoods?|cities|city|postal)\b/, reply: () => `We deliver to ${areas.join(', ') || 'the areas listed on /areas'}. Each area page shows the next open run dates.` },
      { topic: 'how', test: /\bhow (does it|do you) work\b/, reply: () => 'You pick an area and a run date, send your artwork, approve the proof and pay. We print and deliver, then send photo proof. The steps are on /how-it-works.' }
    ],
    // the same capture the contact form uses, so the team sees the chat lead in Leads and the hub (one implementation)
    async lead(a) {
      const name = typeof a.name === 'string' ? a.name.trim() : '';
      if (!a.email && !a.phone) return { ok: false, missing: 'an email address or a phone number' };
      if (!name) return { ok: false, missing: 'a name' };
      const lead = cleanLead({ name, email: a.email, phone: a.phone, message: a.note ?? 'Started in live chat.', consent_marketing: false });
      if (!lead.ok) return { ok: false, missing: 'a valid email address or phone number' };
      try {
        const out = await rpc<{ lead_id: string; number: string | null; repeat: boolean }>('capture', { p: { kind: 'contact', name, email: lead.lead.email, phone: lead.lead.phone, message: lead.lead.message, source: 'chat', path: '/' } });
        if (!out.repeat) {
          const s = await siteData();
          const staffTo = await rpc<string>('setting_text', { p_key: 'staff_alert_email' });
          if (lead.lead.email) await queue('advertiser_enquiry_received', lead.lead.email, { name, reply_promise: setting(s, 'reply_promise') }, s, `enq:${out.lead_id}`);
          if (staffTo) await queue('staff_lead_new', staffTo, { url: `${setting(s, 'site_origin')}/staff/leads` }, s, `stafflead:${out.lead_id}`);
        }
        return { ok: true, reference: out.lead_id.slice(0, 8) };
      } catch { return { ok: false, missing: 'a valid email address or phone number' }; }
    },
    leadThanks: (name, ref) => `Thanks${name ? `, ${name}` : ''}. Your message is with our team (reference ${ref}). They will reply by email or phone.`
  };
}

/** The visitor route's dependencies: the assistant answers from the facts in plain code, then through the website's AI. */
export async function visitorDeps(): Promise<VisitorDeps> {
  const brand = await adrunnersChat();
  return {
    db: chatDb,
    choices: () => ['Which areas do you have?', 'How does it work?', 'What does it cost?'],
    greeting: () => 'Hi, this is the AdRunners assistant. Ask about areas, run dates or how it works, or ask for a person.',
    answer: async (st, text) => codeThenAi(brand, siteAi(), { history: st.history, text, liked: st.liked, passed: st.passed, page: st.page, item: st.item, name: st.name, email: st.email, phone: st.phone }),
    // the chat waits for a person: a question the FAQ knows is still answered at once (REQ-103)
    known: (st, text) => siteAnswer(brand, siteAi(), { text, history: st.history, waits: true })
  };
}
