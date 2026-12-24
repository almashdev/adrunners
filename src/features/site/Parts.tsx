import Link from 'next/link'
import { ArrowRight, ChevronDown } from 'lucide-react'
import type { ReactNode } from 'react'
import { calendarDay } from '@/lib/clock'

// The shared look of every public page: buttons, section heads, cards, tables, questions. No page draws its own.
export const btn = 'btn btn--primary btn-shimmer group inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-brand-dark px-6 py-3 text-center font-semibold text-white transition-colors hover:bg-brand-deep'
export const btnGhost = 'btn btn--ghost group inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-black/20 bg-white px-6 py-3 text-center font-semibold text-black transition-colors hover:border-black/50'
export const btnOnDark = 'btn btn--ghost group inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-white/25 px-6 py-3 text-center font-semibold text-white transition-colors hover:border-white/60'
export const quiet = 'inline-flex min-h-[44px] items-center gap-1.5 font-semibold text-brand-dark underline underline-offset-4'
export const h2 = 'font-display text-2xl font-extrabold tracking-tight text-black sm:text-[1.75rem]'
export const card = 'rounded-2xl border border-black/10 bg-cream p-6'
export const cardWhite = 'rounded-2xl border border-black/10 bg-white p-6 shadow-[0_10px_30px_-24px_rgb(0_0_0/0.4)]'
export const wrap = 'mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8'

export const Arrow = () => <ArrowRight className="h-4 w-4 shrink-0 transition-transform duration-150 group-hover:translate-x-1" strokeWidth={2.5} aria-hidden="true" />

export function Section({ id, tone = 'white', tight = false, label, children }: { id?: string; tone?: 'white' | 'cream' | 'black'; tight?: boolean; label?: string; children: ReactNode }) {
  const bg = { white: 'bg-white', cream: 'bg-cream', black: 'relative overflow-hidden bg-black text-white' }[tone]
  return <section id={id} aria-label={label} className={`${bg} scroll-mt-16 ${tight ? 'py-12 lg:py-14' : 'py-14 lg:py-20'}`}><div className={`${wrap} relative`}>{children}</div></section>
}

export function SectionHead({ tag, title, lead, dark = false, center = false, children }: { tag?: string; title: string; lead?: ReactNode; dark?: boolean; center?: boolean; children?: ReactNode }) {
  return (
    <div className={`rv flex flex-col gap-5 ${center ? 'items-center text-center' : 'lg:flex-row lg:items-end lg:justify-between'}`}>
      <div className="min-w-0 max-w-2xl">
        {tag && <p className={`section-tag ${dark ? '!text-white/65' : ''}`}>{tag}</p>}
        <h2 className={`mt-2 text-balance font-display text-3xl font-extrabold leading-tight tracking-tight sm:text-4xl ${dark ? 'text-white' : 'text-black'}`}>{title}</h2>
        {lead && <p className={`mt-3 text-pretty text-base leading-relaxed sm:text-lg ${dark ? 'text-white/70' : 'text-mid'}`}>{lead}</p>}
      </div>
      {children && <div className="flex shrink-0 flex-wrap gap-3">{children}</div>}
    </div>
  )
}

/** Questions that open on a tap. The answers are in the page either way, so search engines and "find in page" see them. */
export function Questions({ items, columns = false }: { items: ReadonlyArray<{ question: string; answer: string }>; columns?: boolean }) {
  return (
    <div className={columns ? 'grid items-start gap-3 lg:grid-cols-2' : 'space-y-3'} data-testid="questions">
      {items.map((q) => (
        <details key={q.question} className="qa group rounded-2xl border border-black/10 bg-white">
          <summary className="flex min-h-[56px] cursor-pointer list-none items-center justify-between gap-4 px-5 py-3.5 font-display font-bold text-black [&::-webkit-details-marker]:hidden">
            <span className="min-w-0">{q.question}</span>
            <ChevronDown className="h-5 w-5 shrink-0 text-brand-dark transition-transform duration-200 group-open:rotate-180" strokeWidth={2.5} aria-hidden="true" />
          </summary>
          <p className="max-w-3xl px-5 pb-5 leading-relaxed text-mid">{q.answer}</p>
        </details>
      ))}
    </div>
  )
}

/** A plain table: first column names the row, numbers line up on the right. Never wider than its card. */
export function DataTable({ head, rows, caption, testid }: { head: string[]; rows: ReactNode[][]; caption: string; testid?: string }) {
  return (
    <table className="w-full text-left text-[0.9375rem]" data-testid={testid}>
      <caption className="sr-only">{caption}</caption>
      <thead><tr>{head.map((x, i) => <th key={x} scope="col" className={`border-b border-black/15 py-2.5 text-sm font-semibold text-mid ${i ? 'pl-3 text-right' : 'pr-3'}`}>{x}</th>)}</tr></thead>
      <tbody>{rows.map((r, n) => <tr key={n} className="border-b border-black/[0.07] last:border-0">{r.map((x, i) => (i === 0 ? <th key={i} scope="row" className="py-2.5 pr-3 font-medium text-black">{x}</th> : <td key={i} className="py-2.5 pl-3 text-right font-semibold tabular-nums text-black">{x}</td>))}</tr>)}</tbody>
    </table>
  )
}

/** A run date as a small calendar page. The full date is read out by the text beside it. */
export function DateTile({ iso, dark = false }: { iso: string; dark?: boolean }) {
  return (
    <span aria-hidden="true" className={`flex h-[60px] w-[54px] shrink-0 flex-col overflow-hidden rounded-xl border text-center ${dark ? 'border-white/20 bg-white text-black' : 'border-black/10 bg-white text-black'}`}>
      <span className="bg-brand-dark py-0.5 text-[0.6875rem] font-bold uppercase tracking-wider text-white">{calendarDay(iso).slice(0, 3)}</span>
      <span className="flex flex-1 items-center justify-center font-display text-2xl font-extrabold leading-none">{Number(iso.slice(8, 10))}</span>
    </span>
  )
}

/** The slots of a run as a row of blocks: filled is taken, outlined is open. */
export function SlotMeter({ open, capacity }: { open: number; capacity: number }) {
  const n = Math.min(capacity, 12)
  const taken = Math.round(((capacity - open) / Math.max(1, capacity)) * n)
  return <span aria-hidden="true" className="flex gap-1">{Array.from({ length: n }, (_, i) => <i key={i} className={`h-2 flex-1 rounded-full ${i < taken ? 'bg-black/70' : 'bg-brand/35'}`} />)}</span>
}

export const TextLink = ({ href, children }: { href: string; children: ReactNode }) => <Link href={href} className={`${quiet} group`}>{children}<Arrow /></Link>
