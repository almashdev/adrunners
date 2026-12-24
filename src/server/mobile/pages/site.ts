import { brandPanel, bullets, cards, cta, custom, h2, h3, hero, links, p, page, rich, section, steps, type Block, type CardItem, type ViewDoc } from '@/features/mobile/view';
import { MENU } from '@/features/site/menu';
import {
  AREAS_HEADER, AREAS_MORE, AREAS_NOTE, AREAS_SUB, CALC_HEADER, CONTACT_COPY, EXCLUSIVITY, FINAL_CTA, FOOTER_LINKS, HERO_BADGE, HERO_CTA_PRIMARY, HERO_CTA_SECOND,
  HERO_LEAD, HERO_STATS, HERO_TITLE, HOW_HEADER, HOW_STEPS, STREET_TAG, VALUE_ITEMS, WEB_SUPPORT, WHY_FEATURES, WHY_HEADER,
} from '@/features/site/home-copy';
import { cancellationDoc, privacyDoc, termsDoc, type LegalDoc, type Para } from '@/features/site/legal-copy';
import {
  ABOUT, BUNDLES, bundleCodes, bundleFacts, bundleLate, bundleQuestions, bundleRepeat, bpText, CAREERS, DELIVER, deliverFaq, centsText, CONTACT_PAGE, FAQ_PAGE, HOW_PAGE, PARTNERS, partnerFaq, partnerLead,
  partnerSteps, pctText, PRICING,
} from '@/features/site/pages-copy';
import { flatWords } from '@/features/partners/model';
import { payCents } from '@/features/routes/model';
import { deliveryRole } from '@/features/routes/role';
import { FAQ } from '@/lib/faq';
import { dollarsCents } from '@/lib/money';
import { calcDistPrice, calcPrintPrice, rateCard } from '@/lib/pricing';
import { phoneDigits, setting, type SiteData } from '@/lib/site-types';
import { guideBlocks } from './guide-html';
import { registerPage } from './registry';

// REQ-094 site area: one pure builder per website page. Each reads the same data and words the web page reads (the shared
// copy modules in src/features/site and the same rate card, settings and area rows), so the app says what the website says.
type Trail = Array<[string, string?]>;
const home: Trail = [['Home', '/']];
/** The first footer row is the home page sections and the contact paths (up to Contact); the rest of the links make the second row. */
const FOOTER_MAIN = FOOTER_LINKS.findIndex((l) => l.href === '/contact') + 1;
const footer = (site: SiteData): Block[] => [
  { t: 'footer', links: FOOTER_LINKS.slice(0, FOOTER_MAIN).map((l) => ({ label: l.label, to: l.href })), rows: [FOOTER_LINKS.slice(FOOTER_MAIN).map((l) => ({ label: l.label, to: l.href }))], phone: setting(site, 'phone') || undefined, copy: `© ${new Date().getFullYear()} AdRunners. All rights reserved.` },
  custom('pause')];
const top = (tag: string, title: string, lead?: string): Block => hero(tag, title, lead);
const para = (x: Para): Block => (typeof x === 'string' ? p(x) : rich(x));
const doc = (path: string, trail: Trail | undefined, blocks: Block[], site: SiteData): ViewDoc => page(path, trail ?? [], [...blocks, ...footer(site)]);
const asDoc = (d: LegalDoc): Block[] => [p(`Last updated ${d.updated}.`), ...d.sections.flatMap((s): Block[] => [h2(s.title), ...s.paras.map(para)])];
const how = HOW_STEPS.map((s) => ({ number: s.number, icon: s.icon, title: s.title, body: s.body }));
const why = WHY_FEATURES.map((f) => ({ icon: f.icon, title: f.title, body: f.body }));
const exclusive = brandPanel({ dark: true, title: EXCLUSIVITY.title, accent: EXCLUSIVITY.accent, body: EXCLUSIVITY.body, points: EXCLUSIVITY.points, ctas: [{ label: EXCLUSIVITY.cta, href: '/contact' }] });
const webSupport = brandPanel({ tag: WEB_SUPPORT.tag, title: WEB_SUPPORT.title, body: WEB_SUPPORT.lead, points: WEB_SUPPORT.points.map((text) => ({ icon: '→', text })), ctas: [{ label: WEB_SUPPORT.cta, href: '/contact', kind: 'quiet' }], note: WEB_SUPPORT.side });
const closing = (second: string) => brandPanel({ dark: true, logo: true, tag: FINAL_CTA.tag, title: FINAL_CTA.title, body: FINAL_CTA.lead, ctas: [{ label: FINAL_CTA.primary, href: '/contact' }, { label: FINAL_CTA.second, href: second, kind: 'quiet' }] });

export function homePage(site: SiteData): ViewDoc {
  const phone = setting(site, 'phone');
  const areaCards: CardItem[] = [
    ...site.areas.map((a) => ({ icon: a.icon ?? '📍', title: a.name, body: AREAS_SUB, href: `/areas/${a.slug}` })),
    { icon: AREAS_MORE.icon, title: AREAS_MORE.name, body: AREAS_MORE.sub },
  ];
  const details = [
    ...(phoneDigits(site) ? [{ label: phone, href: `tel:${phoneDigits(site)}`, detail: 'Phone' }] : []),
    { label: setting(site, 'support_email'), href: `mailto:${setting(site, 'support_email')}`, detail: 'Email' },
  ];
  return { title: '', path: '/', blocks: [
    { t: 'showcase', dark: true, logo: 'AdRunners', badge: HERO_BADGE, title: HERO_TITLE, lead: HERO_LEAD, ctas: [{ label: HERO_CTA_PRIMARY, to: '/contact' }, { label: HERO_CTA_SECOND, to: '#how-it-works', kind: 'quiet' }], stats: HERO_STATS.map((s) => ({ value: s.display, label: s.label })) },
    custom('street', { tag: STREET_TAG }),
    { t: 'marquee', items: VALUE_ITEMS, speed: 'normal', tone: 'accent' },
    section(HOW_HEADER.tag, HOW_HEADER.title, undefined, 'how-it-works'), ...cards(how),
    section(WHY_HEADER.tag, WHY_HEADER.title, undefined, 'why-adrunners'), ...cards(why),
    exclusive,
    section(AREAS_HEADER.tag, AREAS_HEADER.title, undefined, 'areas'), ...cards(areaCards), p(AREAS_NOTE),
    section(CALC_HEADER.tag, CALC_HEADER.title, CALC_HEADER.lead, 'calculator'), custom('calculator'),
    webSupport,
    section(CONTACT_COPY.tag, CONTACT_COPY.title, CONTACT_COPY.lead, 'contact'),
    links([...details, { label: CONTACT_COPY.area, href: '/areas', detail: 'Service Area' }]), custom('contact'),
    closing('#calculator'),
    ...footer(site),
  ] };
}

export function aboutPage(site: SiteData): ViewDoc {
  return doc('/about', [...home, ['About']], [
    top('About', ABOUT.title, ABOUT.lead),
    ...ABOUT.sections.flatMap((s): Block[] => [h2(s.h), rich(s.p)]),
    cta(ABOUT.cta, undefined, [{ label: ABOUT.cta, href: '/request' }]),
  ], site);
}

export function howPage(site: SiteData): ViewDoc {
  return doc('/how-it-works', [...home, ['How it works']], [
    top(HOW_PAGE.tag, HOW_PAGE.title),
    section(HOW_HEADER.tag, HOW_HEADER.title), ...cards(how),
    h2(HOW_PAGE.onlineTitle), ...cards(HOW_PAGE.online.map(([title, body], i) => ({ badge: `Step ${i + 1}`, title, body }))),
    rich(HOW_PAGE.note),
    section(WHY_HEADER.tag, WHY_HEADER.title), ...cards(why),
    exclusive, webSupport, closing('/#calculator'),
  ], site);
}

export function pricingPage(site: SiteData): ViewDoc {
  const c = rateCard(site);
  const sample = [1000, 2500, 5000, 10000].filter((q) => q >= c.qty_min && q <= c.qty_max);
  const size = Object.keys(c.print_base)[1] ?? Object.keys(c.print_base)[0] ?? '';
  const first = Object.keys(c.freq_mult)[0] ?? '';
  const adj = [
    ...Object.entries(c.sides_mult).filter(([, m]) => m !== 1).map(([k, m]) => `${k}: ${pctText(m)}`),
    ...Object.entries(c.color_mult).filter(([, m]) => m !== 1).map(([k, m]) => `${k}: ${pctText(m)}`),
    ...Object.entries(c.paper_add).filter(([, a]) => a > 0).map(([k, a]) => `${k}: add ${centsText(a)} per piece`),
  ];
  return doc('/pricing', [...home, ['Pricing']], [
    top(PRICING.tag, PRICING.title, `Printing is priced per piece, distribution per door. Book both together and the bundle discount takes ${Math.round(c.bundle_discount * 100)}% off.`),
    h2(PRICING.printTitle),
    { t: 'table', head: ['Size (inches)', 'Full colour, one side'], rows: Object.entries(c.print_base).map(([k, v]) => [k, centsText(v)]) },
    bullets(adj),
    h2(PRICING.qtyTitle),
    { t: 'table', head: ['Pieces', 'Print price'], rows: c.qty_breaks.map(([q, m]) => [`${q.toLocaleString('en-CA')} or more`, pctText(m)]) },
    h2(PRICING.distTitle),
    { t: 'table', head: ['Area', 'Per door', 'Per 1,000 doors'], rows: site.areas.map((a) => [a.name, centsText(c.dist_base * a.dist_mult), `$${calcDistPrice(c, 1000, [a.name], first)}`]) },
    h2(PRICING.bundlesTitle),
    p(`${size} full colour, double sided, printed and delivered once in ${site.areas[0]?.name}, bundle discount included.`),
    { t: 'table', head: ['Pieces', 'Estimate'], rows: sample.map((q) => {
      const sub = calcPrintPrice(c, q, size, 'Full Colour', 'Double Sided', 'Standard') + calcDistPrice(c, q, site.areas[0] ? [site.areas[0].name] : [], 'One-Time');
      return [q.toLocaleString('en-CA'), `$${(sub - Math.round(sub * c.bundle_discount)).toLocaleString('en-CA')}`];
    }) },
    p(setting(site, 'estimate_note')),
    cta(PRICING.cta, undefined, [{ label: PRICING.cta, href: '/#calculator' }, { label: PRICING.ctaSecond, href: '/request', kind: 'quiet' }]),
  ], site);
}

export function bundlesPage(site: SiteData): ViewDoc {
  const f = bundleFacts(site.settings);
  return doc('/bundles', [...home, ['Pricing', '/pricing'], ['Bundles']], [
    top(BUNDLES.tag, BUNDLES.title, BUNDLES.lead),
    h2(BUNDLES.saveTitle),
    { t: 'table', head: BUNDLES.saveHead, rows: f.tiers.map(([n, bp]) => [`${n} or more`, bpText(bp)]) },
    p(BUNDLES.saveNote),
    h2(BUNDLES.waysTitle), bullets(BUNDLES.ways.map(([h, t]) => `${h} ${t}`)),
    ...(f.repeat.length ? [h2(BUNDLES.repeatTitle), p(bundleRepeat(f.repeat))] : []),
    h2(BUNDLES.codesTitle), p(bundleCodes(f.cap)),
    h2(BUNDLES.lateTitle), p(bundleLate(f)),
    h2(BUNDLES.questionsTitle), { t: 'faq', items: bundleQuestions(f).map((q) => ({ q: q.question, a: q.answer })) },
    cta(BUNDLES.cta, undefined, [{ label: BUNDLES.cta, href: '/request' }, { label: BUNDLES.ctaSecond, href: '/pricing', kind: 'quiet' }]),
  ], site);
}

export function partnersPage(site: SiteData): ViewDoc {
  const rate = flatWords(Number(setting(site, 'referral_flat_cents')) || 2500);
  const days = Number(setting(site, 'referral_cookie_days')) || 60;
  return doc('/partners', [...home, ['Referral program']], [
    top(PARTNERS.tag, PARTNERS.title, partnerLead(rate)),
    h2(PARTNERS.howTitle), ...cards(partnerSteps(rate).map(([title, body], i) => ({ badge: `Step ${i + 1}`, title, body }))),
    h2(PARTNERS.joinTitle), p(PARTNERS.joinLead), custom('partner-signup'),
    h2(PARTNERS.faqTitle), { t: 'faq', items: partnerFaq(rate, days).map((q) => ({ q: q.question, a: q.answer })) },
    rich(PARTNERS.footNote),
    cta(PARTNERS.cta, undefined, [{ label: PARTNERS.cta, href: '/request' }]),
  ], site);
}

export function faqPage(site: SiteData): ViewDoc {
  return doc('/faq', [...home, ['FAQ']], [
    top(FAQ_PAGE.tag, FAQ_PAGE.title),
    { t: 'faq', items: FAQ.map((f) => ({ q: f.question, a: f.answer })) },
    cta(FAQ_PAGE.cta, undefined, [{ label: FAQ_PAGE.cta, href: '/request' }, { label: FAQ_PAGE.ctaSecond, href: '/pricing', kind: 'quiet' }]),
  ], site);
}

export interface GuideData { title: string; blurb: string; sections: Array<{ slug: string; title: string; blurb: string; html: string }> }
export function guidePage(g: GuideData, site: SiteData): ViewDoc {
  return doc('/guide', [...home, ['Advertiser guide']], [
    top('Guide', g.title, g.blurb || undefined),
    h2('Contents'), steps(g.sections.map((s) => s.title)),
    ...g.sections.flatMap((s): Block[] => [{ t: 'divider' }, h2(s.title), ...(s.blurb ? [p(s.blurb)] : []), ...guideBlocks(s.html)]),
  ], site);
}

export function contactPage(site: SiteData): ViewDoc {
  const details = [
    ...(phoneDigits(site) ? [{ label: setting(site, 'phone'), href: `tel:${phoneDigits(site)}`, detail: 'Phone' }] : []),
    { label: setting(site, 'support_email'), href: `mailto:${setting(site, 'support_email')}`, detail: 'Email' },
    { label: CONTACT_COPY.area, href: '/areas', detail: 'Service Area' },
  ];
  return doc('/contact', [...home, ['Contact']], [
    top(CONTACT_PAGE.tag, CONTACT_PAGE.title),
    section(CONTACT_COPY.tag, CONTACT_COPY.title, CONTACT_COPY.lead),
    h3(CONTACT_COPY.expectTitle), bullets(CONTACT_COPY.expect, 'checks'),
    links(details), custom('contact', { extended: true }),
  ], site);
}

export interface RoleData { id: string; title: string; location: string | null; type: string | null; summary: string | null; applyUrl: string }
export function careersPage(roles: RoleData[] | null, site: SiteData, careersHome: string): ViewDoc {
  const body: Block[] = !roles || roles.length === 0
    ? [cta(roles ? CAREERS.none : CAREERS.failed, CAREERS.noneBody, [{ label: CAREERS.allCta, href: careersHome }])]
    : roles.map((r) => cta(r.title, [[r.type, r.location].filter(Boolean).join(' · '), r.summary].filter(Boolean).join('\n\n') || undefined, [{ label: `Apply for ${r.title}`, href: r.applyUrl }]));
  return doc('/careers', [...home, ['Careers']], [top(CAREERS.tag, CAREERS.title, CAREERS.lead), ...body, links([{ label: DELIVER.careersLink, href: '/deliver' }])], site);
}

/** /deliver: the website's page. The calculator is a table of examples at the public rate, by the same sum as the slider. */
export function deliverPage(roles: RoleData[] | null, site: SiteData, careersHome: string): ViewDoc {
  const rate = Number(setting(site, 'distributor_rate_per_1000_cents')) || 0, role = deliveryRole(roles);
  const apply = cta(role ? role.title : DELIVER.closed, undefined, [{ label: role ? DELIVER.apply : DELIVER.closedCta, href: role?.applyUrl ?? careersHome }]);
  return doc('/deliver', [...home, [DELIVER.tag]], [
    top(DELIVER.tag, DELIVER.title, DELIVER.lead),
    h2(DELIVER.calcTitle), { t: 'table', head: ['Doors', 'Pay'], rows: [250, 500, 1000, 1500, 2000].map((n) => [n.toLocaleString('en-CA'), dollarsCents(payCents(n, rate))]) }, p(DELIVER.calcNote),
    h2(DELIVER.needTitle), bullets(DELIVER.need, 'checks'), apply,
    h2(DELIVER.workTitle), ...cards(DELIVER.work.map(([title, body], i) => ({ number: String(i + 1), title, body }))),
    h2(DELIVER.faqTitle), { t: 'faq', items: deliverFaq(dollarsCents(rate)).map((f) => ({ q: f.question, a: f.answer })) }
  ], site);
}

export const privacyPage = (site: SiteData): ViewDoc => doc('/privacy', [...home, ['Privacy']], [top('Legal', 'Privacy policy'), ...asDoc(privacyDoc(setting(site, 'support_email')))], site);
export const termsPage = (site: SiteData): ViewDoc => doc('/terms', [...home, ['Terms']], [top('Legal', 'Terms of service'), ...asDoc(termsDoc(setting(site, 'support_email'), setting(site, 'estimate_note')))], site);
export const cancellationPage = (site: SiteData): ViewDoc => doc('/cancellation', [...home, ['Cancellation policy']], [top('Legal', 'Cancellation and refund policy'), ...asDoc(cancellationDoc(setting(site, 'support_email')))], site);

/** The Menu tab: the same tree as the website's navigation (src/features/site/menu.ts), the rest of the footer links, and the account entries. */
export function menuPage(signedIn: boolean): ViewDoc {
  const groups: Block[] = MENU.map((m): Block => m.children?.length
    ? links([{ label: m.allLabel ?? m.label, href: m.href }, ...m.children.filter((c) => c.href !== m.href).map((c) => ({ label: c.label, href: c.href }))], m.label)
    : links([{ label: m.label, href: m.href }]));
  const inMenu = new Set(JSON.stringify(MENU).match(/"href":"[^"]*"/g) ?? []);
  const more = FOOTER_LINKS.filter((l) => !l.href.includes('#') && !inMenu.has(`"href":"${l.href}"`) && l.href !== '/sign-in' && l.href !== '/request');
  const account: Block = signedIn
    ? links([{ label: 'My account', href: '/account' }, { label: 'Notifications', href: '/account/notifications' }, { label: 'Password', href: '/account/password' }], 'My account')
    : links([{ label: 'Sign in', href: '/sign-in' }, { label: 'Create an account', href: '/sign-up' }], 'Your account');
  return { title: '', path: signedIn ? '/__menu?in=1' : '/__menu', blocks: [account, ...groups, links(more, 'More')] };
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
registerPage('/deliver', async () => {
  const { openRoles, CAREERS_HOME } = await import('@/server/careers');
  return deliverPage(await openRoles(), await site(), CAREERS_HOME);
});
registerPage('/__menu', (ctx) => menuPage(ctx.signedIn));
