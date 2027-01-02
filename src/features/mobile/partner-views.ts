import { dueWords, FORECAST, forecastWords, groups, moneyTiles, MY_WORD, myNext, payLine, PORTAL, PROBLEM, routeLine, routeReady, RULES, RULES_DONE, type MyRoutes } from '../routes/model.ts';
import { fileSize, longDate, shownKinds, versionLine, type FeedItem, type InvestorMe, type Library } from '@almash/kit/investor';
import { calendarDay } from '@/lib/clock';
import { dollarsCents } from '@/lib/money';
import { ADDRESS_SOON, bareAddress } from '@/lib/site-types';
import { lineSpec, PRINT_COPY, printPrice, printStatus, printStep, type PrintJob } from '@/features/print/copy';
import { STATEMENT_COPY, statementView, type MonthStatement, DISTRIBUTOR_COPY, DOCUMENT_COPY, documentState, type DistributorDocs, DISTRIBUTOR_TILES, DISTRIBUTOR_WORD, METHOD_WORD, REFERRAL_COPY, REFERRAL_TILES, REFERRAL_WORD, bankOnFile, distributorLead, distributorTitle, referralLead, tipLine, type TipShare } from '@/features/partner/copy';

// What the native partner screens draw, built from the same data and words as the website pages (investor portal, /my-partner, /my-statement).
// Display-ready strings: the phone formats nothing.
export interface InvestorDoc { id: string; title: string; detail: string; file: 'pdf' | 'link' }
export interface InvestorSection { key: string; label: string; items: InvestorDoc[] }
export interface InvestorFeedView { id: string; title: string; when: string; points: string[] }
export interface InvestorNoticeView { item: string; title: string; when: string; read: boolean }

const sections = (library: Library): InvestorSection[] => shownKinds(library).map((k) => ({ key: k.key, label: k.label,
  items: k.items.map((i) => ({ id: i.id, title: i.title, detail: `${versionLine(i)}${i.size_bytes ? `, ${fileSize(i.size_bytes)}` : ''}`, file: i.file_kind })) }));
const feedView = (feed: FeedItem[]): InvestorFeedView[] => feed.map((f) => ({ id: f.id, title: f.title, when: f.date ? longDate(f.date) : 'built, going live soon', points: f.points }));

export function investorHome(business: string, me: InvestorMe, library: Library, feed: FeedItem[]) {
  return { title: `Hello ${me.name.split(/\s+/)[0] ?? ''}`, lead: `Your ${business} documents and what each release added.`, unread: me.unread,
    sections: sections(library), latestLimit: 4, feed: feedView(feed.slice(0, 3)), feedHeading: `What's new at ${business}` };
}
export function investorDocuments(library: Library) {
  return { title: 'Documents', lead: 'The business plan, the financial forecast, the pitch deck and the feature decks, at their latest version. A PDF opens through a private link that works for 5 minutes.',
    empty: 'The documents are being prepared. Each one is emailed to you as it is added.', sections: sections(library) };
}
export function investorUpdates(business: string, me: InvestorMe, feed: FeedItem[]) {
  return { title: 'Updates', noticesHeading: 'Document notices', notices: me.notices.map((n): InvestorNoticeView => ({ item: n.item, title: `${n.title}, version ${n.version}`, when: longDate(n.at), read: n.read })),
    feedHeading: `What's new at ${business}`, feedLead: `What each release of the ${business} platform added, in plain words, newest first.`, empty: 'The first release notes appear here as they are written.', feed: feedView(feed) };
}

export interface ReferralData { business_name: string; status: string; code: string; rate_text: string; waiting_cents: number; approved_cents: number; paid_cents: number;
  rows: Array<{ who: string; month: string; status: string; amount_cents: number | null }>; payouts: Array<{ paid_on: string; amount_cents: number; method: string }> }
export function referralView(d: ReferralData, own: string | null) {
  return { kind: 'referral' as const, tag: REFERRAL_COPY.tag, title: d.business_name, lead: referralLead(d), code: d.code, link: own && `${own}/r/${d.code}`,
    tiles: [[REFERRAL_TILES[0], d.waiting_cents], [REFERRAL_TILES[1], d.approved_cents], [REFERRAL_TILES[2], d.paid_cents]].map(([label, c]) => ({ label: label as string, value: dollarsCents(c as number) })),
    shareHeading: REFERRAL_COPY.shareHeading, shareText: `${own ? `Your link: ${bareAddress(own)}/r/${d.code}. Or ask` : `${ADDRESS_SOON} Until then, ask`} the business to type ${d.code} as the referral code on the slot request form.`,
    referralsHeading: REFERRAL_COPY.referralsHeading, noReferrals: REFERRAL_COPY.noReferrals, head: REFERRAL_COPY.head,
    rows: d.rows.map((r) => ({ who: r.who, month: r.month, state: REFERRAL_WORD[r.status] ?? r.status, fee: r.amount_cents === null ? '' : dollarsCents(r.amount_cents) })),
    paidHeading: REFERRAL_COPY.paidHeading, payouts: d.payouts.map((o) => `${calendarDay(o.paid_on)}: ${dollarsCents(o.amount_cents)} by ${METHOD_WORD[o.method] ?? o.method}`) };
}

export interface DistributorData { statements?: MonthStatement[]; documents?: DistributorDocs; bank_link?: boolean; tips?: TipShare[]; name: string; rate_per_1000_cents: number; waiting_cents: number; owed_cents: number; paid_cents: number;
  drops: Array<{ drop_on: string; doors: number; rate_per_1000_cents: number; amount_cents: number; status: string; run_date: string | null; area: string | null }>;
  payouts: Array<{ paid_on: string; amount_cents: number; method: string; first_drop_on: string; last_drop_on: string }> }
export interface BankData { holder: string; last4: string; verified: boolean }
export function distributorView(d: DistributorData, bank: BankData | null) {
  const C = DISTRIBUTOR_COPY;
  return { kind: 'distributor' as const, tag: C.tag, title: distributorTitle(d.name), lead: distributorLead(d.rate_per_1000_cents),
    tiles: [[DISTRIBUTOR_TILES[0], d.waiting_cents], [DISTRIBUTOR_TILES[1], d.owed_cents], [DISTRIBUTOR_TILES[2], d.paid_cents]].map(([label, c]) => ({ label: label as string, value: dollarsCents(c as number) })),
    dropsHeading: C.dropsHeading, noDrops: C.noDrops, head: C.head,
    drops: d.drops.map((r) => ({ date: calendarDay(r.drop_on), area: r.area ?? '', doors: r.doors.toLocaleString('en-CA'), rate: dollarsCents(r.rate_per_1000_cents), amount: dollarsCents(r.amount_cents), state: DISTRIBUTOR_WORD[r.status] ?? r.status })),
    monthly: { ...STATEMENT_COPY, months: (d.statements ?? []).map((s) => statementView(s, calendarDay)) },
    tipsHeading: C.tipsHeading, tipsIntro: C.tipsIntro, tips: (d.tips ?? []).map((t) => tipLine(t, calendarDay)),
    paidHeading: C.paidHeading, payouts: d.payouts.map((o) => `${calendarDay(o.paid_on)}: ${dollarsCents(o.amount_cents)} by ${METHOD_WORD[o.method] ?? o.method}, for drops from ${calendarDay(o.first_drop_on)} to ${calendarDay(o.last_drop_on)}`),
    bankHeading: C.bankHeading, bankIntro: C.bankIntro, bankHelp: C.bankHelp, bankAsk: d.bank_link ? null : C.bankAsk, bankSaved: C.bankSaved, bankOnFile: bank ? bankOnFile(bank) : null, mismatch: C.mismatch,
    documents: d.documents ? { words: DOCUMENT_COPY, kinds: d.documents.kinds.map((k) => ({ id: k.id, name: k.name, hint: k.hint, needs_end: k.needs_end })),
      docs: d.documents.docs.map((x) => ({ id: x.id, title: x.kind, state: documentState(x, calendarDay), again: x.status === 'returned' || x.ended, pdf: x.pdf })) } : null };
}
/** The printer's page (/print-job/[token]): the same words, files and one next step as the site. */
export function printView(j: PrintJob) {
  const C = PRINT_COPY, step = printStep(j), price = printPrice(j);
  return { kind: 'printer' as const, tag: C.tag, title: `${j.number} for ${j.printer}`, step, cancelled: step === 'cancelled',
    lead: step === 'cancelled' ? printStatus(j) : `${j.total.toLocaleString('en-CA')} ${j.total === 1 ? 'piece' : 'pieces'} for the ${j.area} run, due ${calendarDay(j.due_on)}.`,
    nextHeading: step === 'accept' ? C.accept : 'What is next', status: step === 'accept' ? null : printStatus(j), acceptHelp: C.acceptHelp, late: C.late,
    price: price ? `${price}${j.ready_on ? `, ready ${calendarDay(j.ready_on)}` : ''}${j.tracking ? `, tracking ${j.tracking}` : ''}` : null,
    initial: { cost: j.cost_cents ? (j.cost_cents / 100).toFixed(2) : '', ready_on: j.ready_on ?? j.due_on, note: j.printer_note ?? '' },
    filesHeading: C.filesHeading, paper: j.paper ? `Paper and finish: ${j.paper}` : null,
    lines: j.lines.map((l) => ({ label: l.label, spec: lineSpec(l) || 'Size as in the file', quantity: l.quantity.toLocaleString('en-CA'), file: l.file, file_name: `${l.label}.${({ 'application/pdf': 'pdf', 'image/png': 'png', 'image/jpeg': 'jpg' } as Record<string, string>)[l.file_type ?? ''] ?? 'pdf'}`, file_size: l.file_bytes ? fileSize(l.file_bytes) : null })),
    deliverHeading: C.deliverHeading, deliverTo: j.deliver_to, note: j.note };
}
export type PrintView = ReturnType<typeof printView>;
export type ReferralView = ReturnType<typeof referralView>;
export type DistributorView = ReturnType<typeof distributorView>;

/** The distributor's routes for the native screen: the data the website's page reads, with the same words beside it. */
export const routesView = (d: MyRoutes) => ({ ...d, tiles: moneyTiles(d.money), next: myNext(d), coming: forecastWords(d.forecast),
  groups: groups(d).map((g) => ({ key: g.key, title: g.title, ids: g.routes.map((r) => r.id) })),
  lines: Object.fromEntries(d.routes.map((r) => [r.id, { sub: `${routeLine(r)} ${dueWords(r.due_from, r.due_to)}`, state: MY_WORD[r.status] ?? r.status, pay: payLine(r.doors_planned, d.rate_per_1000_cents), ...(r.status === 'accepted' ? { ready: routeReady(r, d.today) } : {}) }])),
  words: { ...PORTAL, forecast: FORECAST, rules: RULES, rules_done: RULES_DONE, problems: PROBLEM } });
