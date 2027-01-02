'use client'

import { ArrowRight, BellRing, CalendarCheck, CircleCheck } from 'lucide-react'
import { useState } from 'react'
import { resetBotCheck } from '@/features/site/forms'
import { runDate } from '@/features/request/OpenRuns'
import type { SiteArea, SiteData, SiteRun } from '@/lib/site-types'
import { isFull, isTaken, otherOptions, type Hold } from './rules'

const input = 'min-h-[48px] w-full rounded-xl border border-border bg-white px-3.5 text-base text-black focus:border-brand-dark focus:outline-none focus:ring-2 focus:ring-brand/20'

/** Shown on the request form as soon as a run has no room for this business: why, what is available instead, and the waitlist. */
export function Availability({ site, area, run, industry, who, bot, hold, onPick }: { site: SiteData; area?: SiteArea; run?: SiteRun; industry: string; who: { name: string; business: string; email: string; phone: string }; bot: string; hold?: Hold | null; onPick: (area: string, run: string) => void }) {
  const [me, setMe] = useState<{ name?: string; email?: string }>({}), [state, setState] = useState<{ key: string; busy?: boolean; ok?: boolean; message?: string }>({ key: '' })
  if (!area || !run) return null
  const full = isFull(run, hold), taken = isTaken(run, industry, hold)
  if (!full && !taken) return null
  const name = me.name ?? who.name, email = me.email ?? who.email, trade = site.industries.find((i) => i.id === industry)?.name ?? '', { here, near } = otherOptions(site, area, run, industry), key = `${run.id}:${industry}`, mine = state.key === key ? state : { key }
  async function join() {
    const problem = !industry ? 'Pick your industry first.' : !name.trim() ? 'Add your name.' : !/^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(email.trim()) ? 'Add your email, so we can tell you.' : ''
    if (problem) { setState({ key, message: problem }); return }
    setState({ key, busy: true })
    try {
      const r = await fetch('/api/waitlist', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ run_id: run!.id, industry, name, email, business_name: who.business, phone: who.phone, turnstile: bot }) })
      const j = (await r.json().catch(() => null)) as { ok?: boolean; message?: string } | null
      setState({ key, ok: !!j?.ok, message: j?.message ?? 'That did not save. Try again in a moment.' })
    } catch { setState({ key, message: 'We could not reach the site. Check your connection and try again.' }) }
    resetBotCheck()
  }
  const pick = (a: SiteArea, r: SiteRun, text: string) => (
    <button key={r.id} type="button" onClick={() => onPick(a.slug, r.id)} className="flex min-h-[52px] w-full items-center gap-3 rounded-xl border border-border bg-white px-4 py-2 text-left text-base text-black transition-colors hover:border-brand-dark">
      <CalendarCheck aria-hidden="true" className="size-5 shrink-0 text-brand-dark" /><span className="min-w-0 flex-1"><strong>{text}</strong><span className="block text-sm text-mid">{runDate(r.run_date)}, {r.open_slots} open</span></span><ArrowRight aria-hidden="true" className="size-5 shrink-0 text-brand-dark" /></button>)
  return (
    <div role="status" className="rounded-2xl border border-border bg-cream p-5 md:col-span-2" data-testid="availability">
      <p className="font-display text-lg font-bold text-black">{full ? `The ${runDate(run.run_date)} run in ${area.name} is full` : `${trade} is taken on this run`}</p>
      {!full && <p className="mt-1 text-base text-mid">We take one business per industry, so nobody shares a door with a rival.</p>}
      {(here || near.length > 0) && <div className="mt-4 space-y-2"><p className="text-sm font-semibold text-black">Available right now</p>{here && pick(area, here.run, `${area.name}, another date`)}{near.map((n) => pick(n.area, n.run, n.area.name))}</div>}
      {site.settings.waitlist_on !== false && (mine.ok ? <p className="mt-4 flex items-start gap-2 text-base font-semibold text-emerald-800" data-testid="waitlist-joined"><CircleCheck aria-hidden="true" className="mt-0.5 size-5 shrink-0" />{mine.message}</p> : (
        <div className="mt-5 border-t border-border pt-4"><p className="flex items-center gap-2 text-sm font-semibold text-black"><BellRing aria-hidden="true" className="size-5 text-brand-dark" />Or wait for this one. We email you if a place opens.</p>
          <div className="mt-3 grid gap-3 sm:grid-cols-[1fr_1fr_auto]"><input aria-label="Name for the waitlist" placeholder="Your name" autoComplete="name" maxLength={120} className={input} value={name} onChange={(e) => setMe((m) => ({ ...m, name: e.target.value }))} />
            <input aria-label="Email for the waitlist" placeholder="Email" type="email" autoComplete="email" maxLength={254} className={input} value={email} onChange={(e) => setMe((m) => ({ ...m, email: e.target.value }))} />
            <button type="button" onClick={() => void join()} disabled={mine.busy} className="inline-flex min-h-[48px] items-center justify-center rounded-xl bg-brand-dark px-6 font-semibold text-white transition-colors hover:bg-brand-deep disabled:opacity-60">{mine.busy ? 'Joining' : 'Join the waitlist'}</button></div>
          {mine.message && <p role="alert" className="mt-2 text-sm font-semibold text-red-700">{mine.message}</p>}</div>))}
    </div>
  )
}
