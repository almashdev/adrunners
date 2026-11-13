import type { ReactNode } from 'react'

export const STATUS_WORD: Record<string, string> = { requested: 'Requested', quoted: 'Quoted', booked: 'Booked', artwork_ok: 'Artwork approved', printed: 'Printed', delivered: 'Delivered', cancelled: 'Cancelled',
  planned: 'Planned', printing: 'Printing', out: 'Out for delivery', done: 'Done', new: 'New', contacted: 'Contacted', won: 'Won', lost: 'Lost', spam: 'Spam', missing: 'Missing', received: 'Received', approved: 'Approved' }
const TONE: Record<string, string> = { requested: 'bg-amber-100 text-amber-900', new: 'bg-amber-100 text-amber-900', missing: 'bg-amber-100 text-amber-900', cancelled: 'bg-neutral-200 text-neutral-700', lost: 'bg-neutral-200 text-neutral-700', spam: 'bg-neutral-200 text-neutral-700',
  delivered: 'bg-emerald-100 text-emerald-900', done: 'bg-emerald-100 text-emerald-900', won: 'bg-emerald-100 text-emerald-900', approved: 'bg-emerald-100 text-emerald-900' }
export const Badge = ({ status }: { status: string }) => <span className={`inline-block whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ${TONE[status] ?? 'bg-brand-light text-brand-dark'}`}>{STATUS_WORD[status] ?? status}</span>

export const Title = ({ children, sub }: { children: ReactNode; sub?: ReactNode }) => (<div className="mb-6"><h1 className="font-display text-2xl font-extrabold tracking-tight text-black">{children}</h1>{sub && <p className="mt-1 text-sm text-mid">{sub}</p>}</div>)
export const Panel = ({ title, children }: { title?: string; children: ReactNode }) => (<section className="rounded-xl border border-border bg-white p-5">{title && <h2 className="mb-3 font-display text-lg font-bold text-black">{title}</h2>}{children}</section>)
export const Empty = ({ children }: { children: ReactNode }) => <p className="rounded-xl border border-dashed border-border bg-white p-6 text-sm text-mid">{children}</p>
export const when = (iso: string | null | undefined) => (iso ? new Date(iso).toLocaleString('en-CA', { timeZone: 'America/Toronto', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : '')
export const day = (iso: string | null | undefined) => (iso ? new Date(`${iso.slice(0, 10)}T12:00:00Z`).toLocaleDateString('en-CA', { timeZone: 'UTC', year: 'numeric', month: 'short', day: 'numeric' }) : '')
export const dollars = (cents: number | null | undefined) => (cents === null || cents === undefined ? '' : `$${(cents / 100).toLocaleString('en-CA')}`)
export const th = 'px-3 py-2 text-left text-xs font-semibold uppercase tracking-wide text-mid'
export const td = 'px-3 py-2.5 align-top text-sm text-black'
export function Table({ head, children }: { head: string[]; children: ReactNode }) {
  return (<div className="overflow-x-auto rounded-xl border border-border bg-white"><table className="w-full min-w-[640px]"><thead className="border-b border-border bg-cream"><tr>{head.map((h) => <th key={h} scope="col" className={th}>{h}</th>)}</tr></thead><tbody className="divide-y divide-border">{children}</tbody></table></div>)
}
