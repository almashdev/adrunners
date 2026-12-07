import type { Block, Card, PageDoc, RichPart } from '@/features/mobile/blocks';
import { MENU } from '@/features/site/menu';
import {
  AREAS_HEADER, AREAS_MORE, AREAS_NOTE, AREAS_SUB, CALC_HEADER, CONTACT_COPY, EXCLUSIVITY, FINAL_CTA, FOOTER_LINKS, HERO_BADGE, HERO_CTA_PRIMARY, HERO_CTA_SECOND,
  HERO_LEAD, HERO_STATS, HERO_TITLE, HOW_HEADER, HOW_STEPS, STREET_TAG, VALUE_ITEMS, WEB_SUPPORT, WHY_FEATURES, WHY_HEADER,
} from '@/features/site/home-copy';
import { cancellationDoc, privacyDoc, termsDoc, type LegalDoc, type Para } from '@/features/site/legal-copy';
import {
  ABOUT, BUNDLES, bundleCodes, bundleFacts, bundleLate, bundleQuestions, bpText, CAREERS, centsText, CONTACT_PAGE, FAQ_PAGE, HOW_PAGE, PARTNERS, partnerFaq, partnerLead,
  partnerSteps, pctText, PRICING,
} from '@/features/site/pages-copy';
import { SITE_DESCRIPTION, SITE_TITLE } from '@/lib/seo';
import { flatWords } from '@/features/partners/model';
import { FAQ } from '@/lib/faq';
import { calcDistPrice, calcPrintPrice, rateCard } from '@/lib/pricing';
import { phoneDigits, setting, type SiteData } from '@/lib/site-types';
import { guideBlocks } from './guide-html';
import { registerPage } from './registry';

// REQ-094 site area: one pure builder per website page. Each reads the same data and words the web page reads (the shared
// copy modules in src/features/site and the same rate card, settings and area rows), so the app says what the website says.
type Trail = Array<[string, string?]>;
const home: Trail = [['Home', '/']];
const rich = (parts: RichPart[], quiet = true): Block => ({ kind: 'rich', parts, quiet });
const footerBlock = (site: SiteData): Block => ({ kind: 'footer', links: FOOTER_LINKS.map((l) => ({ label: l.label, href: l.href })), phone: setting(site, 'phone') || undefined, copy: 'AdRunners. All rights reserved.' });
const top = (tag: string, title: string, lead?: string): Block => ({ kind: 'hero', eyebrow: tag, title, lead });
const para = (p: Para): Block => (typeof p === 'string' ? { kind: 'text', text: p, quiet: true } : rich(p));
const doc = (path: string, title: string, description: string, trail: Trail | undefined, blocks: Block[], site: SiteData): PageDoc => ({ path, title, description, trail: trail?.length ? trail : undefined, blocks: [...blocks, footerBlock(site)] });
const asDoc = (d: LegalDoc): Block[] => [{ kind: 'text', text: `Last updated ${d.updated}.`, quiet: true }, ...d.sections.flatMap((s): Block[] => [{ kind: 'heading', level: 2, text: s.title }, ...s.paras.map(para)])];

export function homePage(site: SiteData): PageDoc {
  const phone = setting(site, 'phone');
  const areaCards: Card[] = [
    ...site.areas.map((a) => ({ icon: a.icon ?? '📍', title: a.name, body: AREAS_SUB, href: `/areas/${a.slug}` })),
    { icon: AREAS_MORE.icon, title: AREAS_MORE.name, body: AREAS_MORE.sub },
  ];
  const details = [
    ...(phoneDigits(site) ? [{ label: phone, href: `tel:${phoneDigits(site)}`, detail: 'Phone' }] : []),
    { label: setting(site, 'support_email'), href: `mailto:${setting(site, 'support_email')}`, detail: 'Email' },
  ];
  const blocks: Block[] = [
    { kind: 'showcase', badge: HERO_BADGE, title: HERO_TITLE, lead: HERO_LEAD, tag: STREET_TAG,
      ctas: [{ label: HERO_CTA_PRIMARY, href: '/contact' }, { label: HERO_CTA_SECOND, href: '#how-it-works', kind: 'quiet' }],
      stats: HERO_STATS.map((s) => ({ value: s.display, label: s.label })) },
    { kind: 'marquee', items: VALUE_ITEMS },
    { kind: 'section', id: 'how-it-works', tag: HOW_HEADER.tag, title: HOW_HEADER.title },
    { kind: 'cards', items: HOW_STEPS.map((s) => ({ number: s.number, icon: s.icon, title: s.title, body: s.body })) },
    { kind: 'section', id: 'why-adrunners', tag: WHY_HEADER.tag, title: WHY_HEADER.title },
    { kind: 'cards', items: WHY_FEATURES.map((f) => ({ icon: f.icon, title: f.title, body: f.body })) },
    { kind: 'panel', dark: true, title: EXCLUSIVITY.title, accent: EXCLUSIVITY.accent, body: EXCLUSIVITY.body, points: EXCLUSIVITY.points, ctas: [{ label: EXCLUSIVITY.cta, href: '/contact' }] },
    { kind: 'section', id: 'areas', tag: AREAS_HEADER.tag, title: AREAS_HEADER.title },
    { kind: 'cards', items: areaCards },
    { kind: 'text', text: AREAS_NOTE, quiet: true },
    { kind: 'section', id: 'calculator', tag: CALC_HEADER.tag, title: CALC_HEADER.title, lead: CALC_HEADER.lead },
    { kind: 'form', name: 'calculator' },
    { kind: 'panel', tag: WEB_SUPPORT.tag, title: WEB_SUPPORT.title, body: WEB_SUPPORT.lead, points: WEB_SUPPORT.points.map((text) => ({ icon: '→', text })), ctas: [{ label: WEB_SUPPORT.cta, href: '/contact', kind: 'quiet' }], note: WEB_SUPPORT.side },
    { kind: 'section', id: 'contact', tag: CONTACT_COPY.tag, title: CONTACT_COPY.title, lead: CONTACT_COPY.lead },
    { kind: 'links', items: [...details, { label: CONTACT_COPY.area, href: '/areas', detail: 'Service Area' }] },
    { kind: 'form', name: 'contact' },
    { kind: 'panel', dark: true, logo: true, tag: FINAL_CTA.tag, title: FINAL_CTA.title, body: FINAL_CTA.lead, ctas: [{ label: FINAL_CTA.primary, href: '/contact' }, { label: FINAL_CTA.second, href: '#calculator', kind: 'quiet' }] },
    footerBlock(site),
  ];
  return { path: '/', title: SITE_TITLE, description: SITE_DESCRIPTION, blocks };
}

export function aboutPage(site: SiteData): PageDoc {
  return doc('/about', 'About AdRunners, Door to Door Advertising', 'AdRunners prints door hangers and flyers and delivers them door to door across the Greater Toronto Area, one business per industry on each shared run.', [...home, ['About']], [
    top('About', ABOUT.title, ABOUT.lead),
    ...ABOUT.sections.flatMap((s): Block[] => [{ kind: 'heading', level: 2, text: s.h }, rich(s.p)]),
    { kind: 'cta', title: ABOUT.cta, ctas: [{ label: ABOUT.cta, href: '/request' }] },
  ], site);
}

export function howPage(site: SiteData): PageDoc {
  return doc('/how-it-works', 'How AdRunners Campaigns Work', 'How an AdRunners campaign runs, step by step: choose your campaign, we print your door hangers, we deliver them door to door, you get more leads.', [...home, ['How it works']], [
    top(HOW_PAGE.tag, HOW_PAGE.title),
    { kind: 'section', tag: HOW_HEADER.tag, title: HOW_HEADER.title },
    { kind: 'cards', items: HOW_STEPS.map((s) => ({ number: s.number, icon: s.icon, title: s.title, body: s.body })) },
    { kind: 'heading', level: 2, text: HOW_PAGE.onlineTitle },
    { kind: 'cards', items: HOW_PAGE.online.map(([title, body], i) => ({ badge: `Step ${i + 1}`, title, body })) },
    rich(HOW_PAGE.note),
    { kind: 'section', tag: WHY_HEADER.tag, title: WHY_HEADER.title },
    { kind: 'cards', items: WHY_FEATURES.map((f) => ({ icon: f.icon, title: f.title, body: f.body })) },
    { kind: 'panel', dark: true, title: EXCLUSIVITY.title, accent: EXCLUSIVITY.accent, body: EXCLUSIVITY.body, points: EXCLUSIVITY.points, ctas: [{ label: EXCLUSIVITY.cta, href: '/contact' }] },
    { kind: 'panel', tag: WEB_SUPPORT.tag, title: WEB_SUPPORT.title, body: WEB_SUPPORT.lead, points: WEB_SUPPORT.points.map((text) => ({ icon: '→', text })), ctas: [{ label: WEB_SUPPORT.cta, href: '/contact', kind: 'quiet' }], note: WEB_SUPPORT.side },
    { kind: 'panel', dark: true, logo: true, tag: FINAL_CTA.tag, title: FINAL_CTA.title, body: FINAL_CTA.lead, ctas: [{ label: FINAL_CTA.primary, href: '/contact' }, { label: FINAL_CTA.second, href: '/#calculator', kind: 'quiet' }] },
  ], site);
}

export function pricingPage(site: SiteData): PageDoc {
  const c = rateCard(site);
  const sample = [1000, 2500, 5000, 10000].filter((q) => q >= c.qty_min && q <= c.qty_max);
  const size = Object.keys(c.print_base)[1] ?? Object.keys(c.print_base)[0] ?? '';
  const first = Object.keys(c.freq_mult)[0] ?? '';
  const adj = [
    ...Object.entries(c.sides_mult).filter(([, m]) => m !== 1).map(([k, m]) => `${k}: ${pctText(m)}`),
    ...Object.entries(c.color_mult).filter(([, m]) => m !== 1).map(([k, m]) => `${k}: ${pctText(m)}`),
    ...Object.entries(c.paper_add).filter(([, a]) => a > 0).map(([k, a]) => `${k}: add ${centsText(a)} per piece`),
  ];
  return doc('/pricing', 'Door Hanger and Flyer Pricing', 'Current AdRunners prices for door hanger printing and door-to-door distribution in the GTA, by size, quantity and area, with the bundle discount.', [...home, ['Pricing']], [
    top(PRICING.tag, PRICING.title, `Printing is priced per piece, distribution per door. Book both together and the bundle discount takes ${Math.round(c.bundle_discount * 100)}% off.`),
    { kind: 'heading', level: 2, text: PRICING.printTitle },
    { kind: 'table', head: ['Size (inches)', 'Full colour, one side'], rows: Object.entries(c.print_base).map(([k, v]) => [k, centsText(v)]) },
    { kind: 'list', style: 'bullets', items: adj },
    { kind: 'heading', level: 2, text: PRICING.qtyTitle },
    { kind: 'table', head: ['Pieces', 'Print price'], rows: c.qty_breaks.map(([q, m]) => [`${q.toLocaleString('en-CA')} or more`, pctText(m)]) },
    { kind: 'heading', level: 2, text: PRICING.distTitle },
    { kind: 'table', head: ['Area', 'Per door', 'Per 1,000 doors'], rows: site.areas.map((a) => [a.name, centsText(c.dist_base * a.dist_mult), `$${calcDistPrice(c, 1000, [a.name], first)}`]) },
    { kind: 'heading', level: 2, text: PRICING.bundlesTitle },
    { kind: 'text', quiet: true, text: `${size} full colour, double sided, printed and delivered once in ${site.areas[0]?.name}, bundle discount included.` },
    { kind: 'table', head: ['Pieces', 'Estimate'], rows: sample.map((q) => {
      const sub = calcPrintPrice(c, q, size, 'Full Colour', 'Double Sided', 'Standard') + calcDistPrice(c, q, site.areas[0] ? [site.areas[0].name] : [], 'One-Time');
      return [q.toLocaleString('en-CA'), `$${(sub - Math.round(sub * c.bundle_discount)).toLocaleString('en-CA')}`];
    }) },
    { kind: 'text', quiet: true, text: setting(site, 'estimate_note') },
    { kind: 'cta', title: PRICING.cta, ctas: [{ label: PRICING.cta, href: '/#calculator' }, { label: PRICING.ctaSecond, href: '/request', kind: 'quiet' }] },
  ], site);
}

export function bundlesPage(site: SiteData): PageDoc {
  const f = bundleFacts(site.settings);
  return doc('/bundles', 'Bundles and Multi-Month Door Hanger Campaigns', 'Book several months, several areas, or flyers with door hangers in one campaign and save on every slot. How bundle savings, promo codes and late booking work.', [...home, ['Pricing', '/pricing'], ['Bundles']], [
    top(BUNDLES.tag, BUNDLES.title, BUNDLES.lead),
    { kind: 'heading', level: 2, text: BUNDLES.saveTitle },
    { kind: 'table', head: BUNDLES.saveHead, rows: f.tiers.map(([n, bp]) => [`${n} or more`, bpText(bp)]) },
    { kind: 'text', quiet: true, text: BUNDLES.saveNote },
    { kind: 'heading', level: 2, text: BUNDLES.waysTitle },
    { kind: 'list', style: 'bullets', items: BUNDLES.ways.map(([h, t]) => `${h} ${t}`) },
    { kind: 'heading', level: 2, text: BUNDLES.codesTitle },
    { kind: 'text', quiet: true, text: bundleCodes(f.cap) },
    { kind: 'heading', level: 2, text: BUNDLES.lateTitle },
    { kind: 'text', quiet: true, text: bundleLate(f) },
    { kind: 'heading', level: 2, text: BUNDLES.questionsTitle },
    { kind: 'faq', items: bundleQuestions(f).map((q) => ({ q: q.question, a: q.answer })) },
    { kind: 'cta', title: BUNDLES.cta, ctas: [{ label: BUNDLES.cta, href: '/request' }, { label: BUNDLES.ctaSecond, href: '/pricing', kind: 'quiet' }] },
  ], site);
}

export function partnersPage(site: SiteData): PageDoc {
  const rate = flatWords(Number(setting(site, 'referral_flat_cents')) || 2500);
  const days = Number(setting(site, 'referral_cookie_days')) || 60;
  return doc('/partners', 'Referral Partner Program for Local Businesses', 'Print shops, agencies and local businesses earn a fee for every advertiser they send to AdRunners whose door hanger slot runs and is paid in full.', [...home, ['Referral program']], [
    top(PARTNERS.tag, PARTNERS.title, partnerLead(rate)),
    { kind: 'heading', level: 2, text: PARTNERS.howTitle },
    { kind: 'cards', items: partnerSteps(rate).map(([title, body], i) => ({ badge: `Step ${i + 1}`, title, body })) },
    { kind: 'heading', level: 2, text: PARTNERS.joinTitle },
    { kind: 'text', quiet: true, text: PARTNERS.joinLead },
    { kind: 'form', name: 'partner-signup' },
    { kind: 'heading', level: 2, text: PARTNERS.faqTitle },
    { kind: 'faq', items: partnerFaq(rate, days).map((q) => ({ q: q.question, a: q.answer })) },
    rich(PARTNERS.footNote),
    { kind: 'cta', title: PARTNERS.cta, ctas: [{ label: PARTNERS.cta, href: '/request' }] },
  ], site);
}

export function faqPage(site: SiteData): PageDoc {
  return doc('/faq', 'Door Hanger Advertising FAQ', 'Answers about AdRunners door hanger and flyer campaigns: industry exclusivity, booking a slot, pricing, artwork, areas and how fast we reply.', [...home, ['FAQ']], [
    top(FAQ_PAGE.tag, FAQ_PAGE.title),
    { kind: 'faq', items: FAQ.map((f) => ({ q: f.question, a: f.answer })) },
    { kind: 'cta', title: FAQ_PAGE.cta, ctas: [{ label: FAQ_PAGE.cta, href: '/request' }, { label: FAQ_PAGE.ctaSecond, href: '/pricing', kind: 'quiet' }] },
  ], site);
}

export interface GuideData { title: string; blurb: string; sections: Array<{ slug: string; title: string; blurb: string; html: string }> }
export function guidePage(g: GuideData, site: SiteData): PageDoc {
  return doc('/guide', 'Advertiser Guide to Door Hanger Campaigns', 'Step by step for advertisers: request a slot on a run, send your artwork, confirm the price and follow your campaign from your AdRunners account.', [...home, ['Advertiser guide']], [
    top('Guide', g.title, g.blurb || undefined),
    { kind: 'heading', level: 2, text: 'Contents' },
    { kind: 'list', style: 'steps', items: g.sections.map((s) => s.title) },
    ...g.sections.flatMap((s): Block[] => [{ kind: 'divider' }, { kind: 'heading', level: 2, text: s.title }, ...(s.blurb ? [{ kind: 'text', quiet: true, text: s.blurb } as Block] : []), ...guideBlocks(s.html)]),
  ], site);
}

export function contactPage(site: SiteData): PageDoc {
  const details = [
    ...(phoneDigits(site) ? [{ label: setting(site, 'phone'), href: `tel:${phoneDigits(site)}`, detail: 'Phone' }] : []),
    { label: setting(site, 'support_email'), href: `mailto:${setting(site, 'support_email')}`, detail: 'Email' },
    { label: CONTACT_COPY.area, href: '/areas', detail: 'Service Area' },
  ];
  return doc('/contact', 'Contact Us', 'Get in touch with AdRunners for door hanger printing and distribution services in the Greater Toronto Area.', [...home, ['Contact']], [
    top(CONTACT_PAGE.tag, CONTACT_PAGE.title),
    { kind: 'section', tag: CONTACT_COPY.tag, title: CONTACT_COPY.title, lead: CONTACT_COPY.lead },
    { kind: 'heading', level: 3, text: CONTACT_COPY.expectTitle },
    { kind: 'list', style: 'checks', items: CONTACT_COPY.expect },
    { kind: 'links', items: details },
    { kind: 'form', name: 'contact', props: { extended: true } },
  ], site);
}

export interface RoleData { id: string; title: string; location: string | null; type: string | null; summary: string | null; applyUrl: string }
export function careersPage(roles: RoleData[] | null, site: SiteData, careersHome: string): PageDoc {
  const body: Block[] = !roles || roles.length === 0
    ? [{ kind: 'cta', title: roles ? CAREERS.none : CAREERS.failed, body: CAREERS.noneBody, ctas: [{ label: CAREERS.allCta, href: careersHome }] }]
    : roles.map((r): Block => ({ kind: 'cta', title: r.title, body: [[r.type, r.location].filter(Boolean).join(' · '), r.summary].filter(Boolean).join('\n\n') || undefined, ctas: [{ label: `Apply for ${r.title}`, href: r.applyUrl }] }));
  return doc('/careers', 'Careers and Open Roles', 'Open roles at AdRunners. See what we are hiring for and apply through the central Almash application with your role already selected.', [...home, ['Careers']], [top(CAREERS.tag, CAREERS.title, CAREERS.lead), ...body], site);
}

export function privacyPage(site: SiteData): PageDoc {
  return doc('/privacy', 'Privacy Policy', 'What AdRunners collects when you use this site or send a request, why we collect it, how long we keep it, and how to see, fix or delete it.', [...home, ['Privacy']], [top('Legal', 'Privacy policy'), ...asDoc(privacyDoc(setting(site, 'support_email')))], site);
}
export function termsPage(site: SiteData): PageDoc {
  return doc('/terms', 'Terms of Service', 'AdRunners terms: quotes, signing and paying, bundles and promo codes, exclusivity, artwork and proofs, changes, cancellations, refunds and the site.', [...home, ['Terms']], [top('Legal', 'Terms of service'), ...asDoc(termsDoc(setting(site, 'support_email'), setting(site, 'estimate_note')))], site);
}
export function cancellationPage(site: SiteData): PageDoc {
  return doc('/cancellation', 'Cancellation and refund policy', 'When you can cancel an AdRunners slot and what you get back: before and after proof approval, once the run is out, and when we cancel or move a run.', [...home, ['Cancellation policy']], [top('Legal', 'Cancellation and refund policy'), ...asDoc(cancellationDoc(setting(site, 'support_email')))], site);
}

/** The Menu tab: the same tree as the website's navigation (src/features/site/menu.ts), the rest of the footer links, and the account entries. */
export function menuPage(signedIn: boolean): PageDoc {
  const groups: Block[] = MENU.map((m): Block => m.children?.length
    ? { kind: 'links', title: m.label, items: [{ label: m.allLabel ?? m.label, href: m.href }, ...m.children.filter((c) => c.href !== m.href).map((c) => ({ label: c.label, href: c.href }))] }
    : { kind: 'links', items: [{ label: m.label, href: m.href }] });
  const inMenu = new Set(JSON.stringify(MENU).match(/"href":"[^"]*"/g) ?? []);
  const more = FOOTER_LINKS.filter((l) => !l.href.includes('#') && !inMenu.has(`"href":"${l.href}"`) && l.href !== '/sign-in' && l.href !== '/request');
  const account: Block = signedIn
    ? { kind: 'links', title: 'My account', items: [{ label: 'My account', href: '/account' }, { label: 'Notifications', href: '/account/notifications' }, { label: 'Password', href: '/account/password' }] }
    : { kind: 'links', title: 'Your account', items: [{ label: 'Sign in', href: '/sign-in' }, { label: 'Create an account', href: '/sign-up' }] };
  const blocks: Block[] = [account, ...groups, { kind: 'links', title: 'More', items: more.map((l) => ({ label: l.label, href: l.href })) }];
  return { path: signedIn ? '/__menu?in=1' : '/__menu', title: 'Menu', blocks };
}

/** The page for a path nothing answers. */
export function notFoundPage(path: string): PageDoc {
  return { path, title: 'Page not found', blocks: [
    top('404', 'That page was not found', 'Check the address, or go back to the home page.'),
    { kind: 'cta', title: 'Where to next?', ctas: [{ label: 'Go to the home page', href: '/' }, { label: 'How it works', href: '/how-it-works', kind: 'quiet' }, { label: 'Contact us', href: '/contact', kind: 'quiet' }] },
  ] };
}

const site = async () => (await import('@/server/site')).siteData();
registerPage('/', async () => homePage(await site()));
registerPage('/about', async () => aboutPage(await site()));
registerPage('/how-it-works', async () => howPage(await site()));
registerPage('/pricing', async () => pricingPage(await site()));
registerPage('/bundles', async () => bundlesPage(await site()));
registerPage('/partners', async () => partnersPage(await site()));
registerPage('/faq', async () => faqPage(await site()));
registerPage('/contact', async () => contactPage(await site()));
registerPage('/privacy', async () => privacyPage(await site()));
registerPage('/terms', async () => termsPage(await site()));
registerPage('/cancellation', async () => cancellationPage(await site()));
registerPage('/guide', async () => {
  const { learn } = await import('@/features/learn/server');
  const g = await learn.publicGuide('advertiser').catch(() => null);
  return g ? guidePage(g, await site()) : null;
});
registerPage('/careers', async () => {
  const { openRoles, CAREERS_HOME } = await import('@/server/careers');
  return careersPage(await openRoles(), await site(), CAREERS_HOME);
});
registerPage('/__menu', (ctx) => {
  return menuPage(ctx.signedIn);
});
