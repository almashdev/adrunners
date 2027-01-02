// REQ-094 staff operations API (server: src/server/mobile/staff-ops.ts, routes: src/features/mobile/routes-staff-ops.ts).
// Pure TypeScript on the app's get and post, so it runs under node --test.
import { query, seg, type Answer } from '@almash/kit/native-app/api-core';
import type { LensDevice } from '@almash/kit/lens/model';
import type { ReplyChannelRow } from '@almash/kit/reply-watch/model';
import type { AgentAsk, AgentOverview } from './agents.ts';
import type { Value } from '../api.ts';

type Client = { get: <T>(p: string) => Promise<Answer<T>>; post: <T>(p: string, b?: unknown) => Promise<Answer<T>> };
/** The Lens overview (server twin: src/features/mobile/lens-overview.ts). */
export interface LensOverview { totals: { views: number; sessions: number; rage: number; dead: number; avg_depth: number };
  pages: Array<{ path: string; device: LensDevice; views: number; rage: number; dead: number }>; channels: Array<{ channel: string; group: string; sessions: number }> }
export interface LedgerTable { title: string; head: string[]; rows: string[][] }
export interface Ledger { view: string; views: Record<string, string>; from: string; to: string; currency: string; problems: number; accounts: Array<{ code: string; name: string }>; periods: Array<{ month: string; closed_at: string; by: string | null }>; tables: LedgerTable[] }
export type Msg = { message: string };
export type LedgerQuery = { view?: string; from?: string; to?: string; account?: string };

export const ledgerPath = (q: LedgerQuery): string => query({ view: q.view, from: q.from, to: q.to, account: q.account });

export function createOpsApi({ get, post }: Client) {
  return {
    ledger: (q: LedgerQuery) => get<Ledger>(`/staff/ops/ledger${ledgerPath(q)}`),
    slotTypes: () => get<{ slot_types: Array<{ id: string; name: string }> }>('/request/options'),
    termsPublish: (audience: 'advertiser' | 'staff' | 'distributor', summary: string) => post<Msg>('/staff/ops/terms-publish', { audience, summary }),
    dataCheckRemind: (id: string, subject: 'advertiser' | 'distributor' = 'advertiser') => post<Msg>('/staff/ops/data-check-remind', { id, subject }),
    emailRules: () => get<{ rows: Array<Record<string, unknown>> }>('/staff/ops/email-rules'),
    emailRule: (template: string, mode: string) => post<Msg>('/staff/ops/email-rule', { template, mode }),
    agents: () => get<AgentOverview>('/staff/ops/agents'),
    agentsAct: (b: AgentAsk) => post<Msg>('/staff/ops/agents-act', b),
    lens: () => get<LensOverview>('/staff/ops/lens'),
    replyChannels: () => get<ReplyChannelRow[]>('/staff/ops/reply-channels'),
    heal: () => get<Record<string, unknown>>('/staff/ops/heal'),
    healAct: (b: { what: 'resolve' | 'save_fix' | 'toggle'; incident?: string; note?: string; action?: string; id?: string; enabled?: boolean }) => post<Msg>('/staff/ops/heal-act', b),
    bugReports: <T>(id?: string) => get<T>(`/staff/ops/bug-reports${query({ id })}`),
    bugReportNew: (b: { happened: string; expected: string; steps: string; severity: string; screen: string; platform: string }) => post<Msg>('/staff/ops/bug-report-new', b),
    bugReportSave: (b: { id: string; status: string; note: string; fixed_in: string }) => post<Msg>('/staff/ops/bug-report', b),
    deck: () => get<{ deck: unknown; updates: unknown[] }>('/staff/ops/deck'),
    investors: () => get<Record<string, unknown>>('/staff/ops/investors'),
    investorsAct: (b: Record<string, Value> & { what: 'save_investor' | 'send_link' | 'archive' }) => post<Msg>('/staff/ops/investors-act', b),
    bookingResults: (id: string, act: string, p: Record<string, unknown>) => post<Msg>(`/staff/results/${seg(id)}`, { do: act, p }),
    investorVersion: (id: string) => get<{ url: string; pdf: boolean; filename: string | null }>(`/staff/ops/investor-version/${seg(id)}`)
  };
}
export type OpsApi = ReturnType<typeof createOpsApi>;

/** The file routes (downloads) as paths under /api/m/v1. */
export const FILES = {
  ledgerExport: (q: LedgerQuery, format: 'csv' | 'pdf') => `/staff/ops/ledger-export${query({ view: q.view, from: q.from, to: q.to, account: q.account, format })}`,
  disputeKit: (id: string) => `/staff/ops/dispute/${seg(id)}/kit`,
  flyer: (id: string) => `/staff/ops/partner/${seg(id)}/flyer`,
  runPhoto: (id: string, small = false) => `/staff/ops/run-photo/${seg(id)}/file${small ? '?s=1' : ''}`,
  routePhoto: (id: string, small = false) => `/staff/ops/route-photo/${seg(id)}/file${small ? '?s=1' : ''}`,
  routeMap: (id: string) => `/staff/ops/route/${seg(id)}/map`,
  artwork: (id: string) => `/staff/ops/artwork/${seg(id)}/file`,
  printPhoto: (id: string) => `/staff/ops/print/${seg(id)}/photo`,
  distributorDocument: (id: string) => `/staff/ops/distributor-document/${seg(id)}/file`,
  receipt: (id: string) => `/staff/ops/expense/${seg(id)}/receipt`,
  statement: (id: string) => `/staff/ops/statement/${seg(id)}/file`,
  document: (id: string) => `/staff/ops/document/${seg(id)}/file`
};
