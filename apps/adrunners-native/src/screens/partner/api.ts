// The partner area's API calls (server: src/server/mobile/partner.ts). Pure TypeScript: the transport is the kit's. The investor
// session token goes in the bearer header; a referral partner or distributor link goes in the body (never in the address).
import type { Track } from '@almash/kit/steps';
import type { ReadyLine } from '@almash/kit/ready/model';
import { createClient, type Answer } from '@almash/kit/native-app/api-core';
import type { GlanceAnswer } from '@almash/kit/native-app/glance';

/** What the widget and the card show, for the person this phone is signed in as. */
export type GlanceSeen = Exclude<GlanceAnswer, 'out' | null>;

export interface DocItem { id: string; title: string; detail: string; file: 'pdf' | 'link' }
export interface DocSection { key: string; label: string; items: DocItem[] }
export interface FeedRow { id: string; title: string; when: string; points: string[] }
export interface InvestorHome { title: string; lead: string; unread: number; sections: DocSection[]; latestLimit: number; feed: FeedRow[]; feedHeading: string }
export interface InvestorDocs { title: string; lead: string; empty: string; sections: DocSection[] }
export interface InvestorUpdates { title: string; noticesHeading: string; notices: Array<{ item: string; title: string; when: string; read: boolean }>; feedHeading: string; feedLead: string; empty: string; feed: FeedRow[] }
export interface Tile { label: string; value: string }
export interface ReferralPage { kind: 'referral'; tag: string; title: string; lead: string; code: string; link: string | null; tiles: Tile[]; shareHeading: string; shareText: string;
  referralsHeading: string; noReferrals: string; head: string[]; rows: Array<{ who: string; month: string; state: string; fee: string }>; paidHeading: string; payouts: string[] }
export interface DistributorPage { kind: 'distributor'; tag: string; title: string; lead: string; tiles: Tile[]; dropsHeading: string; noDrops: string; head: string[];
  drops: Array<{ date: string; area: string; doors: string; rate: string; amount: string; state: string }>; paidHeading: string; payouts: string[]; tipsHeading?: string; tipsIntro?: string; tips?: string[]; monthly?: { heading: string; intro: string; file: string; months: MonthPaper[] };
  bankHeading: string; bankIntro: string; bankHelp: string; bankAsk?: string | null; bankSaved: string; bankOnFile: string | null; mismatch: string; documents?: MyDocuments | null }
/** One monthly statement with its words (server: statementView in src/features/partner/copy.ts). */
export interface MonthPaper { month: string; title: string; totals: Array<[string, string]>; rows: Array<[string, string]> }
/** The documents a distributor sends us (server: distributorView). */
export interface MyDocuments { words: { heading: string; intro: string; none: string; kind: string; ends: string; send: string; sent: string }; kinds: Array<{ id: string; name: string; hint: string | null; needs_end: boolean }>;
  docs: Array<{ id: string; title: string; state: string; again: boolean; pdf: boolean }> }
/** The printer's page of one order (src/features/mobile/partner-views.ts printView). */
export interface PrintPage { kind: 'printer'; tag: string; title: string; lead: string; step: 'accept' | 'wait' | 'print' | 'ship' | 'done' | 'cancelled'; cancelled: boolean; nextHeading: string; status: string | null; acceptHelp: string; late: string; price: string | null;
  initial: { cost: string; ready_on: string; note: string }; filesHeading: string; paper: string | null; lines: Array<{ label: string; spec: string; quantity: string; file: string | null; file_name: string; file_size: string | null }>; deliverHeading: string; deliverTo: string | null; note: string | null }
export interface MyRoute { id: string; name: string; hood: string; area: string; instructions: string | null; streets: string | null; map: string | null; doors_planned: number; doors_done: number | null; due_from: string; due_to: string; status: string; started_at: string | null; back_reason: string | null;
  photos: Array<{ id: string; taken_at: string; place: boolean }>; problems: Array<{ id: string; kind: string; note: string | null; at: string }> }
/** The routes page (server: routesView in src/features/mobile/partner-views.ts). */
export interface RoutesPage { name: string; today: string; rate_per_1000_cents: number; photos_min: number; photos_doors_each: number; photos_max: number; routes: MyRoute[]; tiles?: Array<{ label: string; value: string }>; steps?: Track | null;
  /** The one thing to do now, and what is coming with what it pays (the server's words). */ next?: { title: string; why: string; button: string; route?: string; to?: 'terms' | 'documents' } | null; coming?: { rows: Array<{ id: string; name: string; line: string; pay: string }>; totals: string[] } | null; terms_to_sign?: boolean;
  groups: Array<{ key: string; title: string; ids: string[] }>; lines: Record<string, { sub: string; state: string; pay: string; ready?: ReadyLine[] }>;
  words: { forecast?: { title: string; note: string }; tag: string; none: string; statement: string; expired: string; rules: string[]; rules_done: string; problems: Record<string, string> } }
export interface OpenDoc { url: string; pdf: boolean; filename: string | null }

type Fetch = Parameters<typeof createClient>[4];
export function createPartnerApi(base: string, build: number, buildHeader: string, getInvestorToken: () => Promise<string | null>, f?: Fetch) {
  const inv = createClient(base, build, buildHeader, getInvestorToken, f);
  const open = createClient(base, build, buildHeader, async () => null, f);
  return {
    investorLink: (email: string): Promise<Answer<{ sent: true }>> => open.post('/investor/link', { email }),
    investorSession: (link: string): Promise<Answer<{ token: string; expires_in_days: number }>> => open.post('/investor/session', { link }),
    investorHome: () => inv.get<InvestorHome>('/investor/home'),
    investorDocuments: () => inv.get<InvestorDocs>('/investor/documents'),
    investorUpdates: () => inv.get<InvestorUpdates>('/investor/updates'),
    openDocument: (item: string) => inv.post<OpenDoc>('/investor/open', { item }),
    who: (token: string) => open.post<{ kind: 'referral' | 'distributor' | 'printer' }>('/partner/who', { token }),
    referral: (token: string) => open.post<ReferralPage>('/partner/referral', { token }),
    distributor: (token: string) => open.post<DistributorPage>('/partner/distributor', { token }),
    print: (token: string) => open.post<PrintPage>('/partner/print', { token }),
    routes: (token: string) => open.post<RoutesPage>('/partner/routes', { token }),
    termsLink: (token: string) => open.post<{ path: string }>('/partner/routes/terms', { token }),
    routeStep: (token: string, b: Record<string, string | boolean>) => open.post<RoutesPage>('/partner/routes/do', { ...b, token }),
    routePush: (token: string, push: string, platform: 'ios' | 'android', device: string) => open.post<Record<string, never>>('/partner/push', { token, push, platform, device }),
    glance: (token: string, b: Record<string, unknown>) => open.post<GlanceSeen>('/partner/glance', { ...b, token }),
    glanceCard: (token: string, b: Record<string, unknown>) => open.post<unknown>('/partner/glance/card', { ...b, token }),
    saveBank: (token: string, b: { holder: string; institution_no: string; transit_no: string; account_no: string }) => open.post<Record<string, never>>('/partner/distributor/bank', { token, ...b })
  };
}
export type PartnerApi = ReturnType<typeof createPartnerApi>;
