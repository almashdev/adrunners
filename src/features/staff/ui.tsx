import { Children, cloneElement, Fragment, isValidElement, type ReactElement, type ReactNode } from 'react'
import { listData, type ListOptions } from '@almash/kit/list'
import { ListRows, ListTools } from '@almash/kit/list/tools'
import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import { calendarDay, dayClock } from '@/lib/clock'

export const STATUS_WORD: Record<string, string> = { taken_down: 'Taken down', requested: 'Requested', quoted: 'Quoted', booked: 'Booked', artwork_ok: 'Artwork approved', printed: 'Printed', delivered: 'Delivered', cancelled: 'Cancelled',
  skipped: 'Skipped', draft: 'Draft', sent: 'Waiting for the printer', accepted: 'Accepted', shipped: 'On its way', to_pay: 'To pay', active: 'Active', paused: 'Paused', ended: 'Ended', paid: 'Paid', void: 'Void', planned: 'Planned', printing: 'Printing', out: 'Out for delivery', done: 'Done', open: 'Open', late: 'Overdue', waiting: 'Not paid yet', closed: 'Closed', new: 'New', contacted: 'Contacted', won: 'Won', lost: 'Lost', spam: 'Spam', missing: 'No artwork yet', received: 'Received', approved: 'Approved' }
const TONE: Record<string, string> = { requested: 'bg-amber-100 text-amber-900', new: 'bg-amber-100 text-amber-900', missing: 'bg-amber-100 text-amber-900', cancelled: 'bg-neutral-200 text-neutral-700', skipped: 'bg-neutral-200 text-neutral-700', void: 'bg-neutral-200 text-neutral-700', draft: 'bg-neutral-200 text-neutral-700', to_pay: 'bg-amber-100 text-amber-900', lost: 'bg-neutral-200 text-neutral-700', spam: 'bg-neutral-200 text-neutral-700',
  delivered: 'bg-emerald-100 text-emerald-900', done: 'bg-emerald-100 text-emerald-900', active: 'bg-emerald-100 text-emerald-900', ended: 'bg-neutral-200 text-neutral-700', won: 'bg-emerald-100 text-emerald-900', paid: 'bg-emerald-100 text-emerald-900', approved: 'bg-emerald-100 text-emerald-900', waiting: 'bg-amber-100 text-amber-900', late: 'bg-amber-100 text-amber-900', closed: 'bg-neutral-200 text-neutral-700', signed: 'bg-emerald-100 text-emerald-900', withdrawn: 'bg-neutral-200 text-neutral-700', expired: 'bg-amber-100 text-amber-900' }
export const Badge = ({ status, word }: { status: string; word?: string }) => <span className={`inline-block whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ${TONE[status] ?? 'bg-brand-light text-brand-dark'}`}>{word ?? STATUS_WORD[status] ?? status}</span>

export const Title = ({ children, sub }: { children: ReactNode; sub?: ReactNode }) => (<div className="mb-6"><h1 className="font-display text-3xl font-extrabold tracking-tight text-black">{children}</h1>{sub && <p className="mt-1 text-sm text-mid">{sub}</p>}</div>)
/** The way back from a record to its list. */
export const Back = ({ href, children }: { href: string; children: ReactNode }) => (<Link href={href} className="-mt-1 mb-1 inline-flex min-h-[44px] items-center gap-1.5 text-sm font-semibold text-mid hover:text-black"><ArrowLeft aria-hidden className="size-4" />{children}</Link>)
export const Panel = ({ title, children }: { title?: string; children: ReactNode }) => (<section className="rounded-xl border border-border bg-white p-5">{title && <h2 className="mb-3 font-display text-lg font-bold text-black">{title}</h2>}{children}</section>)
export const Empty = ({ children }: { children: ReactNode }) => <p className="rounded-xl border border-dashed border-border bg-white p-6 text-sm text-mid">{children}</p>
// the kit clock: the same text on the server and in the browser (the reference platform's Release 46)
export const when = (iso: string | null | undefined) => (iso ? dayClock(iso) : '')
export const day = (iso: string | null | undefined) => (iso ? calendarDay(iso) : '')
export const dollars = (cents: number | null | undefined) => (cents === null || cents === undefined ? '' : `$${(cents / 100).toLocaleString('en-CA')}`)
/** How full a run is: "5 of 8 booked" with a bar. */
export const FillBar = ({ booked, capacity }: { booked: number; capacity: number }) => (<span className="block"><span className="block h-2 overflow-hidden rounded-full bg-border" aria-hidden><span className={`block h-full rounded-full ${booked >= capacity ? 'bg-emerald-700' : 'bg-brand-dark'}`} style={{ width: `${Math.min(100, Math.round((booked / Math.max(capacity, 1)) * 100))}%` }} /></span><span className="mt-1 block text-xs text-mid">{booked} of {capacity} booked</span></span>)
export const th = 'px-3 py-2 text-left text-xs font-semibold uppercase tracking-wide text-mid'
export const td = 'px-3 py-2.5 align-top text-sm text-black'
type Cell = ReactElement<{ children?: ReactNode; colSpan?: number }>
/** Each cell carries its column's name, so on a phone the row can stand as a card (globals.css .stk). */
function labelled(rows: ReactNode, head: string[]): ReactNode {
  return Children.map(rows, (row) => {
    if (!isValidElement<{ children?: ReactNode }>(row)) return row
    if (row.type === Fragment) return <Fragment key={row.key}>{labelled(row.props.children, head)}</Fragment>
    if (row.type !== 'tr') return row
    let col = -1
    return cloneElement(row, {}, Children.map(row.props.children, (c) => {
      if (!isValidElement(c)) return c
      col += 1
      const inside = (c as Cell).props.children, empty = Children.toArray(inside).every((x) => x === '')
      // one box per cell, so on a phone the name and the value sit side by side; an empty cell is left out there
      return cloneElement(c as Cell, { 'data-label': (c as Cell).props.colSpan ? '' : head[col] ?? '' } as object, empty ? null : <div>{inside}</div>)
    }))
  })
}
// A computer shows a table; it scrolls sideways when it must, so it takes keyboard focus (and a name) for people who
// scroll with arrow keys. A phone shows each row as a card with the column names in front. From 8 rows on a person can find,
// filter and sort them (kit list); `list` says what the columns do not.
export function Table({ head, children, label, list }: { head: string[]; children: ReactNode; label?: string; list?: ListOptions }) {
  return (<ListTools data={listData(labelled(children, head), head, { id: label, say: (s) => STATUS_WORD[s], ...list })}><div role="region" aria-label={label ?? `Table: ${head.join(', ')}`} tabIndex={0} className="stk overflow-x-auto rounded-xl border border-border bg-white focus:outline-none focus-visible:ring-2 focus-visible:ring-brand"><table className="w-full sm:min-w-[640px]"><thead className="border-b border-border bg-cream"><tr>{head.map((h, i) => <th key={h || i} scope="col" className={th}>{h}</th>)}</tr></thead><tbody className="divide-y divide-border"><ListRows /></tbody></table></div></ListTools>)
}
/** The same tools over records drawn as cards or lines: each child is a plain element (<li>), so its words can be found. */
export function Records({ id, children, className, testId }: { id: string; children: ReactNode; className?: string; testId?: string }) {
  return <ListTools data={listData(children, [], { id, say: (s) => STATUS_WORD[s] })}><ul className={className} data-testid={testId}><ListRows /></ul></ListTools>
}
