/* eslint-disable @next/next/no-img-element -- pictures from our own route, never the optimizer */
'use client'

import { ArrowRight, Download, ExternalLink, FileText, Mail, Phone } from 'lucide-react'
import Link from 'next/link'
import { useState, useSyncExternalStore } from 'react'
import { dayClock } from '@/lib/clock'
import { dollarsCents } from '@/lib/money'
import { ADDRESS_SOON } from '@/lib/site-types'
import { change, type Answer, type OwnerRef } from './client'
import { DayChart } from './DayChart'
import { returnTimes, telHref, type Results } from './model'
import { PageEditor } from './PageEditor'

const cardC = 'rounded-2xl border border-border bg-cream p-5 sm:p-6'
const h = 'font-display text-xl font-bold text-black'
const input = 'min-h-[48px] w-full rounded-xl border border-border bg-white px-3.5 text-base text-black focus:border-brand-dark focus:outline-none focus:ring-2 focus:ring-brand/20'
const main = 'inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-brand-dark px-6 font-semibold text-white transition-colors hover:bg-brand-deep disabled:opacity-60'
const quiet = 'inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-border bg-white px-4 text-sm font-semibold text-black hover:border-mid'
const SaidLine = ({ a }: { a: Answer | null }) => <p aria-live="polite" className={`text-sm font-semibold ${a && !a.ok ? 'text-red-700' : 'text-emerald-800'}`}>{a?.message}</p>

function Tile({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return <div className="rounded-xl bg-white p-3 ring-1 sm:p-4 ring-inset ring-black/5"><dt className="text-sm text-mid">{label}</dt><dd className="mt-1 whitespace-nowrap font-display text-xl font-extrabold tabular-nums sm:text-2xl tracking-tight text-black">{value}</dd>{sub && <dd className="text-xs text-mid">{sub}</dd>}</div>
}

export function NumbersCard({ r, today }: { r: Results; today: string }) {
  const n = r.results, any = n.scans + n.views + n.enquiries + n.calls > 0
  return (
    <section className={cardC} aria-labelledby="res-h" data-testid="results-numbers">
      <h2 id="res-h" className={h}>Results</h2>
      {!any ? <p className="mt-2 text-base text-mid">{n.delivered_at ? 'No scans yet. Some people call or walk in without scanning, so ask new customers how they found you.' : 'Scans, enquiries and calls show here once your piece is on the doors.'}</p> : (<>
        <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
          <Tile label="Scans" value={n.scans.toLocaleString('en-CA')} sub={n.scans ? `from ${n.visitors.toLocaleString('en-CA')} ${n.visitors === 1 ? 'visitor' : 'visitors'}` : undefined} />
          <Tile label="Enquiries" value={n.enquiries.toLocaleString('en-CA')} />
          <Tile label="Taps on call" value={n.calls.toLocaleString('en-CA')} sub={n.directions ? `${n.directions} on directions` : undefined} />
          {n.cost_per_scan_cents !== null && <Tile label="Cost per scan" value={dollarsCents(n.cost_per_scan_cents)} />}
          {n.cost_per_enquiry_cents !== null && <Tile label="Cost per enquiry" value={dollarsCents(n.cost_per_enquiry_cents)} />}
        </dl>
        <div className="mt-6"><DayChart days={n.days} today={today} /></div>
      </>)}
    </section>
  )
}

export function CodeCard({ who, r, onChange }: { who: OwnerRef; r: Results; onChange: (d: Results) => void }) {
  const [pick, setTarget] = useState<Results['target'] | null>(null), target = pick ?? r.target, [url, setUrl] = useState(r.url ?? ''), [busy, setBusy] = useState(false), [said, setSaid] = useState<Answer | null>(null)
  const page = r.page && r.page.status !== 'off'
  async function save(e: React.FormEvent) { e.preventDefault(); setBusy(true); const a = await change(who, 'tracking', { url, target }); if (a.data) { onChange(a.data); setUrl(a.data.url ?? ''); setTarget(null) } setSaid(a); setBusy(false) }
  const nowhere = !r.url && !(r.page?.status === 'live')
  return (
    <section className={cardC} aria-labelledby="qr-h" data-testid="results-code">
      <h2 id="qr-h" className={h}>{'token' in who ? 'Your QR code' : 'QR code'}</h2>
      {!r.scan_url ? <p className="mt-2 text-base text-mid" data-testid="address-soon">{ADDRESS_SOON}</p> : <div className="mt-4 flex flex-wrap gap-5">
        <img src={`/api/qr/${r.code}/svg`} alt="QR code for this request" width={148} height={148} className="size-37 rounded-xl bg-white ring-1 ring-black/10" />
        <div className="min-w-0 flex-1 basis-52">
          <p className="text-base text-black">Print it on {'token' in who ? 'your' : 'the'} piece and each scan is counted.{nowhere ? ' First tell us where it should lead.' : ''}</p>
          <div className="mt-3 flex flex-wrap gap-2">{(['pdf', 'svg', 'png'] as const).map((x) => <a key={x} href={`/api/qr/${r.code}/${x}`} className={quiet} download><Download aria-hidden="true" className="size-4" />{x.toUpperCase()}</a>)}</div>
        </div>
      </div>}
      <form onSubmit={save} noValidate className="mt-5 space-y-3">
        {page && <fieldset><legend className="text-sm font-semibold text-black">A scan opens</legend><div className="mt-2 flex flex-wrap gap-2">
          {([['url', 'My website'], ['page', 'My campaign page']] as const).map(([v, l]) => <label key={v} className={`inline-flex min-h-[44px] cursor-pointer items-center rounded-xl border px-4 text-sm font-semibold focus-within:ring-2 focus-within:ring-brand ${target === v ? 'border-brand-dark bg-brand-light text-black' : 'border-border bg-white text-mid'}`}><input type="radio" name="qr-target" className="sr-only" checked={target === v} onChange={() => setTarget(v)} />{l}</label>)}</div></fieldset>}
        {target === 'url' && <div><label htmlFor="qr-url" className="block text-sm font-semibold text-black">Web address</label><input id="qr-url" inputMode="url" autoCapitalize="none" autoCorrect="off" spellCheck={false} maxLength={500} placeholder="yourbusiness.ca" className={`${input} mt-1`} value={url} onChange={(e) => setUrl(e.target.value)} /></div>}
        <div className="flex flex-wrap items-center gap-3"><button type="submit" className={main} disabled={busy}>{busy ? 'Saving' : 'Save'}</button>{!nowhere && <a href={r.target === 'page' && r.page?.status === 'live' ? `/c/${r.page.slug}` : r.url ?? `/c/${r.page?.slug}`} target="_blank" rel="noopener noreferrer" className={quiet}>Open it<ExternalLink aria-hidden="true" className="size-4" /></a>}</div>
        <SaidLine a={said} />
      </form>
    </section>
  )
}

function Outcome({ who, r, onChange }: { who: OwnerRef; r: Results; onChange: (d: Results) => void }) {
  const n = r.results, [jobs, setJobs] = useState(n.jobs === null ? '' : String(n.jobs)), [value, setValue] = useState(n.job_value_cents === null ? '' : String(n.job_value_cents / 100)), [busy, setBusy] = useState(false), [said, setSaid] = useState<Answer | null>(null)
  const times = returnTimes(n)
  return (
    <section className={cardC} aria-labelledby="out-h" data-testid="results-outcome">
      <h2 id="out-h" className={h}>What did it bring in?</h2>
      <form noValidate className="mt-3 flex flex-wrap items-end gap-3" onSubmit={async (e) => { e.preventDefault(); setBusy(true); const a = await change(who, 'outcome', { jobs, value }); if (a.data) onChange(a.data); setSaid(a.ok ? null : a); setBusy(false) }}>
        <div className="flex-1 basis-32"><label htmlFor="oc-jobs" className="block text-sm font-semibold text-black">New jobs</label><input id="oc-jobs" inputMode="numeric" className={`${input} mt-1`} value={jobs} onChange={(e) => setJobs(e.target.value)} /></div>
        <div className="flex-1 basis-32"><label htmlFor="oc-value" className="block text-sm font-semibold text-black">Average job ($)</label><input id="oc-value" inputMode="decimal" className={`${input} mt-1`} value={value} onChange={(e) => setValue(e.target.value)} /></div>
        <button type="submit" className={main} disabled={busy}>{busy ? 'Saving' : 'Work it out'}</button>
      </form>
      <SaidLine a={said} />
      {n.earned_cents !== null && <p className="mt-4 text-lg text-black" data-testid="return"><strong className="font-display text-2xl font-extrabold tabular-nums">{dollarsCents(n.earned_cents)}</strong> in work{n.paid_cents > 0 ? <> from {dollarsCents(n.paid_cents)} spent{times !== null ? <>. That is <strong>${times.toLocaleString('en-CA')} back for every $1</strong>.</> : '.'}</> : '.'}</p>}
    </section>
  )
}

function Enquiries({ r }: { r: Results }) {
  if (!r.enquiries.length) return null
  return (
    <section className={cardC} aria-labelledby="enq-h" data-testid="results-enquiries">
      <h2 id="enq-h" className={h}>Enquiries</h2>
      <ul className="mt-2 divide-y divide-border">{r.enquiries.map((e) => (
        <li key={e.id} className="py-4"><p className="flex flex-wrap justify-between gap-x-4"><strong className="text-black">{e.name}</strong><span className="text-sm text-mid">{dayClock(e.at)}</span></p>
          {e.message && <p className="mt-1 whitespace-pre-wrap break-words text-base text-black">{e.message}</p>}
          <p className="mt-2 flex flex-wrap gap-2">{e.phone && <a href={telHref(e.phone)} className={quiet}><Phone aria-hidden="true" className="size-4" />{e.phone}</a>}{e.email && <a href={`mailto:${encodeURIComponent(e.email)}`} className={`${quiet} max-w-full`}><Mail aria-hidden="true" className="size-4 shrink-0" /><span className="truncate">{e.email}</span></a>}</p></li>))}</ul>
    </section>
  )
}

/** Shown when this browser holds a design from /design and the request can still take artwork. */
function DesignCard({ token, counted }: { token: string; counted: boolean }) {
  const saved = useSyncExternalStore(() => () => undefined, () => { try { return !!localStorage.getItem('adr_design') } catch { return false } }, () => false)
  return (
    <section className={cardC} aria-labelledby="des-h"><h2 id="des-h" className={h}>{saved ? 'Your design is ready to add' : 'No artwork yet?'}</h2>
      <p className="mt-2 text-base text-mid">{saved ? 'Open it, check it and put it on this request.' : `Make it yourself in a few minutes.${counted ? ' Your counted QR code is already on it.' : ''}`}</p>
      <Link href={`/design#request=${token}`} className={`${main} mt-4`}><FileText aria-hidden="true" className="size-5" />{saved ? 'Open my design' : 'Design my hanger'}</Link></section>
  )
}

/** Everything a door hanger did for its advertiser, on their request page. `artwork` is true while artwork can still be added. */
export function ResultsSection({ token, first, today, artwork, waiting = false }: { token: string; first: Results; today: string; artwork: boolean; waiting?: boolean }) {
  const [r, setR] = useState(first), who = { token }, done = r.status === 'delivered', [open, setOpen] = useState(first.landing_asked && !first.page)
  if (r.status === 'cancelled') return null
  const paid = !['requested', 'quoted'].includes(r.status)
  return (
    <div id="results" className="mt-8 scroll-mt-24 space-y-6" data-testid="results">
      {artwork && !waiting && <DesignCard token={token} counted={!!r.scan_url} />}
      {paid && <NumbersCard r={r} today={today} />}
      {done && <div className="grid items-start gap-6 lg:grid-cols-2"><Outcome who={who} r={r} onChange={setR} />
        <section className={cardC}><h2 className={h}>Ready for the next run?</h2><p className="mt-2 text-base text-mid">Same details, already filled in. You only pick the date.</p><Link href={`/request?again=${token}`} prefetch={false} className={`${main} mt-4`} data-testid="book-again">Book the next run<ArrowRight aria-hidden="true" className="size-5" /></Link></section></div>}
      <Enquiries r={r} />
      <CodeCard who={who} r={r} onChange={setR} />
      {r.landing_on && <section className={cardC} aria-labelledby="page-h" data-testid="results-page">
        <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 id="page-h" className={h}>Campaign page</h2><p className="mt-1 text-base text-mid">{r.page ? 'One page with your offer, your phone and a form.' : 'No website, or want one page just for this offer? Make it here.'}</p></div>
          <button type="button" className={quiet} aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'Close' : r.page ? 'Edit' : 'Make my page'}</button></div>
        {open && <div className="mt-6"><PageEditor who={who} data={r} onChange={setR} /></div>}
      </section>}
    </div>
  )
}
