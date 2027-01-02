import { brandPanel, bullets, card, cards, cta, custom, h2, h3, hero, links, p, page, rich, section, steps, type Block, type CardItem, type ViewDoc } from '@/features/mobile/view';
import { MENU } from '@/features/site/menu';
import {
  AREAS_HEADER, AREAS_MORE, AREAS_NOTE, CALC_HEADER, COMPARE, CONTACT_COPY, EXCLUSIVITY, FINAL_CTA, FOOTER_GROUPS, FOOTER_LINKS, HERO_BADGE, HERO_CTA_PRIMARY, HERO_CTA_SECOND,
  HERO_LEAD, HERO_STATS, HERO_TITLE, HOME_FAQ, REVIEWS, reviewLine, HOW_HEADER, HOW_STEPS, MORE_WAYS, OFFERS, PROOF, PROOF_HEADER, QUICK, quickLine, SIZES, STREET_TAG, VALUE_ITEMS, WEB_SUPPORT, WHY_FEATURES, WHY_HEADER,
} from '@/features/site/home-copy';
import { cancellationDoc, privacyDoc, termsDoc, type LegalDoc, type Para } from '@/features/site/legal-copy';
import {
  ABOUT, BUNDLES, bundleCodes, bundleFacts, bundleLate, bundleQuestions, bundleRepeat, bpText, CAREERS, DELIVER, deliverFaq, centsText, CONTACT_PAGE, FAQ_PAGE, HOW_PAGE, PARTNERS, partnerFaq, partnerLead,
  partnerSteps, pctText, PRICING, shareText, bundleNote,
} from '@/features/site/pages-copy';
import { kindBlock } from '@almash/kit/by-category';
import { KINDS_TITLE, KINDS_WORDS, requestKinds } from '@/features/request/pick';
import { campaignEstimate, nextRun, requestHref } from '@/features/request/quick';
import { runDate } from '@/features/request/run-date';
import { TRADES } from '@/features/site/HangerArt';
import { flatWords } from '@/features/partners/model';
import { payCents } from '@/features/routes/model';
import { deliveryRole } from '@/features/routes/role';
import { FAQ } from '@/lib/faq';
import { dollarsCents } from '@/lib/money';
import { calcDistPrice, calcPrintPrice, perThousand, rateCard } from '@/lib/pricing';
import { phoneDigits, setting, type SiteData } from '@/lib/site-types';
import { publicReviews } from '@/server/reviews';
import { reviewFrom, type PublicReviews } from '@/features/site/review-words';
import { livePages, type LivePage } from '@/server/staff-pages';
import { guideBlocks } from './guide-html';
import { registerPage } from './registry';

// REQ-094 site area: one pure builder per website page. Each reads the same data and words the web page reads (the shared
// copy modules in src/features/site and the same rate card, settings and area rows), so the app says what the website says.
type Trail = Array<[string, string?]>;
const home: Trail = [['Home', '/']];
/** The first footer column is the main row; every other column of the website's footer is a row of its own. */
const toLinks = (g: (typeof FOOTER_GROUPS)[number]) => g.links.map((l) => ({ label: l.label, to: l.href }));
const footer = (site: SiteData): Block[] => [
  { t: 'footer', links: toLinks(FOOTER_GROUPS[0]!), rows: [...FOOTER_GROUPS.slice(1), { title: 'What we do', links: OFFERS }].map(toLinks), phone: setting(site, 'phone') || undefined, copy: `© ${new Date().getFullYear()} AdRunners. All rights reserved.` },
  custom('pause')];
const top = (tag: string, title: string, lead?: string): Block => hero(tag, title, lead);
const para = (x: Para): Block => (typeof x === 'string' ? p(x) : rich(x));
const doc = (path: string, trail: Trail | undefined, blocks: Block[], site: SiteData): ViewDoc => page(path, trail ?? [], [...blocks, ...footer(site)]);
const asDoc = (d: LegalDoc): Block[] => [p(`Last updated ${d.updated}.`), ...d.sections.flatMap((s): Block[] => [h2(s.title), ...s.paras.map(para)])];
const how = HOW_STEPS.map((s) => ({ number: s.number, title: s.title, body: s.body }));
const why = WHY_FEATURES.map((f) => ({ title: f.title, body: f.body }));
const exclusive = brandPanel({ dark: true, title: EXCLUSIVITY.title, accent: EXCLUSIVITY.accent, body: EXCLUSIVITY.body, points: EXCLUSIVITY.points.map((x) => ({ icon: '✓', text: x.text })), ctas: [{ label: EXCLUSIVITY.cta, href: '/request' }] });
const webSupport: Block = { ...brandPanel({ tag: WEB_SUPPORT.tag, title: WEB_SUPPORT.title, body: WEB_SUPPORT.lead, points: WEB_SUPPORT.points.map((text) => ({ icon: '✓', text })), ctas: [{ label: WEB_SUPPORT.cta, href: '/contact', kind: 'quiet' }], note: WEB_SUPPORT.side }), id: 'web-support' };
const proof: Block[] = [section(PROOF_HEADER.tag, PROOF_HEADER.title, PROOF_HEADER.lead), ...cards(PROOF.map((x) => ({ title: x.title, body: x.body }))),
  links(MORE_WAYS.map((x) => ({ label: x.title, href: x.href, detail: x.body })))];
const closing = (second: string) => brandPanel({ dark: true, logo: true, tag: FINAL_CTA.tag, title: FINAL_CTA.title, body: FINAL_CTA.lead, ctas: [{ label: FINAL_CTA.primary, href: '/request' }, { label: FINAL_CTA.second, href: second, kind: 'quiet' }] });

/** What the hero's quick start needs: the areas with their coming runs, a price for each, and the industries. */
export function quickStart(site: SiteData) {
  const c = rateCard(site);
  const qty = Math.min(c.qty_max, Math.max(c.qty_min, QUICK.qty));
  return { ...QUICK, qty, line: `${quickLine(qty)}. ${QUICK.note}`, industries: site.industries,
    areas: site.areas.map((a) => ({ slug: a.slug, name: a.name, price: campaignEstimate(c, a.name, qty).total, runs: a.runs.map((r) => ({ id: r.id, day: runDate(r.run_date), open: r.open_slots, capacity: r.capacity, taken: r.taken })) })) };
}
const heroTrades = TRADES.map((t) => ({ id: t.id, name: t.name, head: t.head, offer: t.offer, small: t.small, a: t.a, b: t.b, ink: t.ink }));
/** The next open run of each area, in the website's words: the date, the slots left and the industries taken. */
function runCardsHome(site: SiteData): CardItem[] {
  const trade = new Map(site.industries.map((i) => [i.id, i.name]));
  return [...site.areas.map((a): CardItem => {
    const run = nextRun(a);
    if (!run) return { title: a.name, badge: 'Next date to be set', body: 'Ask and we tell you first.', href: `/areas/${a.slug}` };
    const taken = run.taken.map((t) => trade.get(t) ?? t);
    return { title: a.name, badge: `${run.open_slots} of ${run.capacity} open`, href: requestHref({ area: a.slug, run: run.id }),
      body: `${runDate(run.run_date)}. ${taken.length ? `Taken: ${taken.slice(0, 3).join(', ')}${taken.length > 3 ? ` and ${taken.length - 3} more` : ''}.` : 'Every industry is still open.'}` };
  }), { title: AREAS_MORE.name, body: `${AREAS_MORE.sub}. ${AREAS_NOTE}`, href: '/contact' }];
}
const sizesTable = (site: SiteData): Block => ({ t: 'table', head: ['Size (inches)', SIZES.from], right: [1], rows: Object.entries(rateCard(site).print_base).map(([k, v]) => [k.replace('x', ' x '), centsText(v)]) });

const reviewCards = (r: PublicReviews, max = 60) => cards(r.rows.slice(0, max).map((x): CardItem => ({ title: `${x.rating} out of 5`, badge: reviewFrom(x), body: x.body ?? undefined })));
export const reviewsPage = (r: PublicReviews, site: SiteData): ViewDoc => doc('/reviews', [...home, ['Reviews']], [top(REVIEWS.tag, REVIEWS.title, REVIEWS.lead), p(`${reviewLine(r)}.`, false), ...reviewCards(r), cta('Your street is next', undefined, [{ label: 'Request a slot', href: '/request' }])], site);

export function homePage(site: SiteData, reviews: PublicReviews | null = null): ViewDoc {
  const phone = setting(site, 'phone');
  const details = [
    ...(phoneDigits(site) ? [{ label: phone, href: `tel:${phoneDigits(site)}`, detail: 'Phone' }] : []),
    ...(setting(site, 'support_email') ? [{ label: setting(site, 'support_email'), href: `mailto:${setting(site, 'support_email')}`, detail: 'Email' }] : []),
  ];
  return { title: '', path: '/', blocks: [
    { t: 'showcase', dark: true, logo: 'AdRunners', badge: HERO_BADGE, title: HERO_TITLE, lead: HERO_LEAD, ctas: [{ label: HERO_CTA_PRIMARY, to: '/request' }, { label: HERO_CTA_SECOND, to: '#how-it-works', kind: 'quiet' }], stats: HERO_STATS.map((s) => ({ value: s.display, label: s.label })) },
    custom('street', { tag: STREET_TAG, trades: heroTrades, quick: quickStart(site) }),
    { t: 'marquee', items: VALUE_ITEMS, speed: 'normal', tone: 'accent' },
    section(AREAS_HEADER.tag, AREAS_HEADER.title, AREAS_HEADER.lead, 'areas'), ...cards(runCardsHome(site)), links([{ label: 'See every date', href: '/areas' }]),
    section(HOW_HEADER.tag, HOW_HEADER.title, undefined, 'how-it-works'), ...cards(how),
    ...proof,
    section(WHY_HEADER.tag, WHY_HEADER.title, undefined, 'why-adrunners'), ...cards(why),
    exclusive,
    section(SIZES.tag, SIZES.title, undefined, 'sizes'), sizesTable(site), links([{ label: SIZES.cta, href: '/pricing' }]),
    section(CALC_HEADER.tag, CALC_HEADER.title, CALC_HEADER.lead, 'calculator'), custom('calculator'),
    section(COMPARE.tag, COMPARE.title, COMPARE.lead, 'compare'), ...COMPARE.head.slice(1).map((name, i) => card({ title: name, body: COMPARE.rows.map((r) => `${r[0]}: ${r[i + 1]}.`).join('\n') })),
    webSupport,
    ...(reviews ? [section(REVIEWS.tag, REVIEWS.title, `${reviewLine(reviews)}.`), ...reviewCards(reviews, 3), links([{ label: REVIEWS.cta, href: '/reviews' }])] : []),
    section(HOME_FAQ.tag, HOME_FAQ.title, undefined, 'questions'), { t: 'faq', items: FAQ.filter((f) => HOME_FAQ.pick.includes(f.question)).map((f) => ({ q: f.question, a: f.answer })) }, links([{ label: HOME_FAQ.cta, href: '/faq' }]),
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
    section(HOW_HEADER.tag, HOW_HEADER.title), ...cards(how), ...proof,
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
  const adj = [
    ...Object.entries(c.sides_mult).filter(([, m]) => m !== 1).map(([k, m]) => `${k}: ${pctText(m)}`),
    ...Object.entries(c.color_mult).filter(([, m]) => m !== 1).map(([k, m]) => `${k}: ${pctText(m)}`),
    ...Object.entries(c.paper_add).filter(([, a]) => a > 0).map(([k, a]) => `${k}: add ${centsText(a)} per piece`),
  ];
  return doc('/pricing', [...home, ['Pricing']], [
    top(PRICING.tag, PRICING.title, `Printing is priced per piece, distribution per door. Book both together and the bundle discount takes ${shareText(c.bundle_discount)} off.`),
    kindBlock(requestKinds(site), KINDS_TITLE, KINDS_WORDS),
    h2(PRICING.bundlesTitle),
    p(`${size} full colour, double sided, printed and delivered once in ${site.areas[0]?.name}, bundle discount included.`),
    { t: 'table', head: ['Doors', 'Estimate', 'A door, all in'], rows: sample.map((q) => {
      const sub = calcPrintPrice(c, q, size, 'Full Colour', 'Double Sided', 'Standard') + calcDistPrice(c, q, site.areas[0] ? [site.areas[0].name] : [], 'One-Time');
      const total = sub - Math.round(sub * c.bundle_discount);
      return [q.toLocaleString('en-CA'), `$${total.toLocaleString('en-CA')}`, centsText(total / q)];
    }) },
    p(setting(site, 'estimate_note')),
    h2(PRICING.printTitle),
    { t: 'table', head: ['Size (inches)', 'Full colour, one side'], rows: Object.entries(c.print_base).map(([k, v]) => [k, centsText(v)]) },
    bullets(adj),
    h2(PRICING.qtyTitle),
    { t: 'table', head: ['Pieces', 'Print price'], rows: c.qty_breaks.map(([q, m]) => [`${q.toLocaleString('en-CA')} or more`, pctText(m)]) },
    h2(PRICING.distTitle),
    { t: 'table', head: ['Area', 'Per door', 'Per 1,000 doors'], rows: site.areas.map((a) => [a.name, centsText(c.dist_base * a.dist_mult), perThousand(site)(a.name)]) },
    cta(PRICING.cta, undefined, [{ label: PRICING.ctaSecond, href: '/request' }, { label: PRICING.cta, href: '/#calculator', kind: 'quiet' }]),
  ], site);
}

export function bundlesPage(site: SiteData): ViewDoc {
  const f = bundleFacts(site.settings);
  return doc('/bundles', [...home, ['Pricing', '/pricing'], ['Bundles']], [
    top(BUNDLES.tag, BUNDLES.title, BUNDLES.lead),
    ...(f.tiers.length ? [h2(BUNDLES.saveTitle),
    { t: 'table' as const, head: BUNDLES.saveHead, rows: f.tiers.map(([n, bp]) => [`${n} or more`, bpText(bp)]) },
    p(bundleNote(f.cap))] : []),
    h2(BUNDLES.waysTitle), bullets(BUNDLES.ways.map(([h, t]) => `${h} ${t}`)),
    ...(f.repeat.length ? [h2(BUNDLES.repeatTitle), p(bundleRepeat(f.repeat, f.cap))] : []),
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

export function contactPage(site: SiteData, people: Pick<LivePage, 'handle' | 'name' | 'headline'>[] = []): ViewDoc {
  const details = [
    ...(phoneDigits(site) ? [{ label: setting(site, 'phone'), href: `tel:${phoneDigits(site)}`, detail: 'Phone' }] : []),
    ...(setting(site, 'support_email') ? [{ label: setting(site, 'support_email'), href: `mailto:${setting(site, 'support_email')}`, detail: 'Email' }] : []),
    { label: CONTACT_COPY.area, href: '/areas', detail: 'Service Area' },
  ];
  return doc('/contact', [...home, ['Contact']], [
    top(CONTACT_PAGE.tag, CONTACT_PAGE.title),
    section(CONTACT_COPY.tag, CONTACT_COPY.title, CONTACT_COPY.lead),
    h3(CONTACT_COPY.expectTitle), bullets(CONTACT_COPY.expect, 'checks'),
    links(details), custom('contact', { extended: true }),
    ...(people.length ? [section('Our people', 'Write to one of us'), links(people.slice(0, 60).map((x) => ({ label: x.name, href: `/p/${x.handle}`, detail: x.headline ?? 'Sales' })))] : []),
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
export function menuPage(signedIn: boolean, gifts = false, reviews = false): ViewDoc {
  const groups: Block[] = MENU.map((m): Block => m.children?.length
    ? links([{ label: m.allLabel ?? m.label, href: m.href }, ...m.children.filter((c) => c.href !== m.href).map((c) => ({ label: c.label, href: c.href }))], m.label)
    : links([{ label: m.label, href: m.href }]));
  const inMenu = new Set(JSON.stringify(MENU).match(/"href":"[^"]*"/g) ?? []);
  const more = FOOTER_LINKS.filter((l) => (!l.href.includes('#') || OFFERS.includes(l)) && !inMenu.has(`"href":"${l.href}"`) && l.href !== '/sign-in' && l.href !== '/request');
  const account: Block = signedIn
    ? links([{ label: 'My account', href: '/account' }, { label: 'Notifications', href: '/account/notifications' }, { label: 'Password', href: '/account/password' }], 'My account')
    : links([{ label: 'Sign in', href: '/sign-in' }, { label: 'Create an account', href: '/sign-up' }], 'Your account');
  return { title: '', path: signedIn ? '/__menu?in=1' : '/__menu', blocks: [account, ...groups, links([...more, ...(gifts ? [{ label: 'Gift cards', href: '/gift-cards' }] : []), ...(reviews ? [{ label: 'Reviews', href: '/reviews' }] : [])], 'More'), links([{ label: 'Investor sign-in', href: '/investor/sign-in' }, { label: 'Staff portal', href: '/staff' }], 'Partners and team')] };
}

const site = async () => (await import('@/server/site')).siteData();
registerPage('/', async () => homePage(await site(), await publicReviews()));
registerPage('/reviews', async () => { const r = await publicReviews(); return r ? reviewsPage(r, await site()) : null; });
registerPage('/about', async () => aboutPage(await site()));
registerPage('/how-it-works', async () => howPage(await site()));
registerPage('/pricing', async () => pricingPage(await site()));
registerPage('/bundles', async () => bundlesPage(await site()));
registerPage('/partners', async () => partnersPage(await site()));
registerPage('/faq', async () => faqPage(await site()));
registerPage('/contact', async () => contactPage(await site(), await livePages().catch(() => [])));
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
registerPage('/__menu', async (ctx) => { const s = (await site().catch(() => null))?.settings; return menuPage(ctx.signedIn, s?.gift_cards_on === true, s?.reviews_shown === true); });
