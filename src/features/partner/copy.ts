import { dollarsCents } from '../../lib/money.ts'

// The words of the referral partner page (/my-partner/[token]) and the distributor statement (/my-statement/[token]).
// One copy: the website pages and the native app's views (src/features/mobile/partner-views.ts) both import it.
export const METHOD_WORD: Record<string, string> = { etransfer: 'e-Transfer', cheque: 'Cheque', bank: 'Bank transfer', other: 'Another way' }

export const REFERRAL_WORD: Record<string, string> = { requested: 'Request sent', accruing: 'Not run or not paid yet', pending_approval: 'Waiting for our approval', approved: 'Approved', paid: 'Paid', reversed: 'Not due', void: 'Not due', taken_back: 'Taken back' }
export const REFERRAL_TILES = ['Waiting for approval', 'Approved, to be paid', 'Paid to you'] as const
export const REFERRAL_COPY = {
  tag: 'Referral partner',
  shareHeading: 'Share your link',
  referralsHeading: 'Your referrals',
  noReferrals: 'No referrals yet. They show here as soon as a business sends a request with your code.',
  head: ['Business', 'Month', 'State', 'Fee'],
  paidHeading: 'Payments to you'
} as const
export const referralLead = (d: { code: string; rate_text: string; status: string }): string =>
  `Your code is ${d.code}. Your fee: ${d.rate_text}.${d.status === 'paused' ? ' Your link is paused: new referrals are not tied to you until we resume it.' : ''}`

export const DISTRIBUTOR_WORD: Record<string, string> = { recorded: 'Being checked', confirmed: 'Confirmed, to be paid', paid: 'Paid' }
export const DISTRIBUTOR_TILES = ['Being checked', 'Confirmed, to be paid', 'Paid to you'] as const
export const DISTRIBUTOR_COPY = {
  tag: 'Distributor statement',
  dropsHeading: 'Your drops',
  noDrops: 'No drops yet.',
  head: ['Date', 'Area', 'Doors', 'Rate per 1,000', 'Amount', 'State'],
  tipsHeading: 'Tips',
  tipsIntro: 'Your share of what advertisers left after a run. It is paid with your drops.',
  paidHeading: 'Payments to you',
  bankHeading: 'Bank account for payments',
  bankAsk: 'For your safety, bank details are added only from your private statement link. Ask us for it and we email it to you.',
  bankIntro: 'Give us a Canadian bank account and, once we confirm it with you by phone, payments go straight to it. Until then we pay you the usual way.',
  bankHelp: 'The numbers are on a void cheque or in your banking app. We keep the account number encrypted and only ever show its last four digits.',
  bankSaved: 'Saved. We will call you to confirm it before we pay to it.',
  mismatch: 'Something does not match your count? Reply to the email that brought you here with the date and the doors.'
} as const
/** One tip share as a line: the run, the amount, its state. A share taken back by a refund is a minus. */
export interface TipShare { on: string; area: string | null; run_date: string | null; amount_cents: number; status: string }
export const tipLine = (t: TipShare, date: (d: string) => string): string =>
  `${date(t.on)}: ${t.amount_cents < 0 ? `-${dollarsCents(-t.amount_cents)}, a tip was refunded` : dollarsCents(t.amount_cents)}${t.area ? `, run in ${t.area}` : ''}${t.run_date ? ` on ${date(t.run_date)}` : ''}. ${t.status === 'paid' ? 'Paid' : 'To be paid'}.`
export const distributorTitle = (name: string): string => `Statement for ${name}`
export const distributorLead = (rateCents: number): string => `Your rate: ${dollarsCents(rateCents)} per 1,000 doors. Each drop keeps the rate it was recorded at.`
export const bankOnFile = (b: { holder: string; last4: string; verified: boolean }): string =>
  `On file: ${b.holder}, account ending ${b.last4}. ${b.verified ? 'Confirmed.' : 'We will call you to confirm it.'}`

/** The documents of a distributor (0206, app.distributor_docs): what may be sent, and each one sent with where it stands. */
export interface DocKind { id: string; name: string; hint: string | null; needs_end: boolean; active?: boolean }
export interface DistributorDoc { id: string; kind: string; needs_end: boolean; status: string; ends_on: string | null; ended: boolean; reason: string | null; created_at: string; pdf: boolean; decided_at?: string | null; decided_by?: string | null; opened?: number }
export interface DistributorDocs { kinds: DocKind[]; docs: DistributorDoc[] }
export const DOCUMENT_COPY = {
  heading: 'Your documents',
  intro: 'Send us a document we asked for, as a PDF or a clear photo. Only Operations and our Admins open it. Cover ID numbers first: we do not need them.',
  none: 'Nothing sent yet.',
  kind: 'Which document', ends: 'The day it ends', file: 'The file (PDF, PNG or JPEG, up to 15 MB)', send: 'Send the document', sent: 'Sent. We check it and write to you.'
} as const
/** Where one document stands, in the distributor's words. */
export const documentState = (d: Pick<DistributorDoc, 'status' | 'ends_on' | 'ended' | 'reason'>, date: (d: string) => string): string =>
  d.status === 'waiting' ? 'We are checking it' : d.status === 'returned' ? `Send it again: ${d.reason ?? ''}` : d.ends_on ? (d.ended ? `Ended on ${date(d.ends_on)}. Send the new one.` : `Approved, good until ${date(d.ends_on)}`) : 'Approved'
