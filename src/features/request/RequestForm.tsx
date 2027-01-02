'use client'

import { AppleRelayNote } from '@almash/kit/forms/relay-note';
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { ChevronDown } from 'lucide-react'
import { setting } from '@/lib/site-types'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { emitTrack } from '@almash/kit/track/emit'
import { useKept } from '@almash/kit/forms/keep'
import { CaptureForm } from '@almash/kit/leads/capture';
import { Consent, sendLead, Trap, Turnstile } from '@/features/site/forms'
import { useSite } from '@/features/site/SiteContext'
import { btn, DateTile, SlotMeter } from '@/features/site/Parts'
import { campaignConfig, campaignEstimate, type Need } from './quick'
import { PICKED_MESSAGE, pickedNote, pickRun } from './pick'
import { runDate } from './run-date'
import { Availability } from '@/features/waitlist/Availability'
import { isFull, isTaken, type Hold } from '@/features/waitlist/rules'
import { bundleFacts } from '@/features/site/pages-copy'

// The slot request in three short steps on one page, with the run and the price beside it: area, slot type, run date, industry, quantity and who to reply to. What is missing is listed
// beside the send button and nothing typed is lost. The database has the last word (a full run, a taken industry).
const input = 'min-h-[48px] w-full min-w-0 rounded-xl border border-black/20 bg-white px-4 py-3 text-base font-medium text-black placeholder:text-mid/70 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/30 disabled:bg-black/[0.04] disabled:text-mid'
const label = 'mb-1.5 block text-sm font-semibold text-black'

export function RequestForm({ initialArea, initialRun, initialPromo = '', initialReferral = '', initialIndustry = '', initialQty = 0, initialSlot = '', initialNeed = 'both', picked = '', initial = {}, hold = null }: { initialArea: string; initialRun: string; initialPromo?: string; initialReferral?: string; initialIndustry?: string; initialQty?: number; initialSlot?: string; initialNeed?: Need; /** the kind we picked this run for (REQ-148) */ picked?: string; initial?: Partial<Record<'slot' | 'industry' | 'quantity' | 'name' | 'business' | 'email' | 'phone' | 'need', string>> & { landing?: boolean }; hold?: (Hold & { token: string }) | null }) {
  const { site, card, me } = useSite()
  const router = useRouter()
  const [f, setF, forget] = useKept('slot-request', { /** the kind the run was picked for, and whether they chose a run themselves since */ pick: '', hand: false, area: site.areas.some((a) => a.slug === initialArea) ? initialArea : '', run: initialRun, slot: (site.slot_types.find((t) => t.id === initialSlot) ?? site.slot_types[0])?.id ?? '', industry: site.industries.some((i) => i.id === initialIndustry) ? initialIndustry : '',
    quantity: String(initialQty >= card.qty_min && initialQty <= card.qty_max ? initialQty : 2500), need: initialNeed as string, artwork: 'ready', months: '1', promo: initialPromo.toUpperCase().slice(0, 24), referral: initialReferral.slice(0, 12), landing: false, ...me, message: '', ...initial, ...(initialNeed === 'delivery' ? { need: 'delivery' } : {}) })
  const [trap, setTrap] = useState('')
  const [consent, setConsent] = useState(false)
  const [token, setToken] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [tried, setTried] = useState(false)
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF((p) => ({ ...p, [k]: e.target.value }))

  const area = site.areas.find((a) => a.slug === f.area)
  const run = area?.runs.find((r) => r.id === f.run)
  const qty = Math.round(Number(f.quantity)), need: Need = f.need === 'delivery' ? 'delivery' : 'both'
  // still the run we picked: a taken industry moves it to the next available one, a run chosen by hand is theirs
  const ours = !!picked && !f.hand && !!run
  const setIndustry = (industry: string) => setF((p) => { const next = ours ? pickRun(site.areas, card, industry) : null; return { ...p, industry, ...(next ? { area: next.area.slug, run: next.run.id } : {}) } })
  // a kind was pressed after something was typed: the pick replaces the run, the rest stays as typed
  useEffect(() => setF((p) => {
    if (p.pick === picked) return p
    const best = picked ? pickRun(site.areas, card, p.industry) : null
    return { ...p, pick: picked, ...(best ? { hand: false, area: best.area.slug, run: best.run.id, slot: initialSlot, need: initialNeed, quantity: String(card.qty_min) } : {}) }
  }), [picked]) // eslint-disable-line react-hooks/exhaustive-deps
  const taken = run && isTaken(run, f.industry, hold), full = run && isFull(run, hold)
  const missing = useMemo(() => {
    const m: string[] = []
    if (!area) m.push('Pick an area')
    if (area && area.runs.length > 0 && !run) m.push('Pick a run date')
    if (full) m.push('That run is full, pick another date')
    if (!f.industry) m.push('Pick your industry')
    if (taken) m.push('Your industry is taken on that run, pick another date')
    if (!Number.isFinite(qty) || qty < card.qty_min || qty > card.qty_max) m.push(`Quantity between ${card.qty_min.toLocaleString('en-CA')} and ${card.qty_max.toLocaleString('en-CA')}`)
    if (!f.name.trim()) m.push('Your name')
    if (!f.business.trim()) m.push('Your business name')
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(f.email.trim())) m.push('A valid email address')
    return m
  }, [area, run, f.industry, f.name, f.business, f.email, qty, taken, full, card.qty_min, card.qty_max])
  const industry = site.industries.find((i) => i.id === f.industry)?.name
  const { tiers } = bundleFacts(site.settings)
  const saving = tiers.filter(([n]) => Number(f.months) >= n).reduce((m, [, bp]) => Math.max(m, bp), 0) / 100
  const price = area && Number.isFinite(qty) && qty >= card.qty_min && qty <= card.qty_max ? campaignEstimate(card, area.name, qty, need) : null
  const money = (n: number) => `$${n.toLocaleString('en-CA')}`

  // Once the address is typed, remember it with the area and run so one reminder can bring the person back (REQ-022).
  function saveDraft() {
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(f.email.trim())) return
    void fetch('/api/request-draft', { method: 'POST', headers: { 'content-type': 'application/json' }, keepalive: true,
      body: JSON.stringify({ email: f.email.trim(), name: f.name.trim() || undefined, area: f.area || undefined, run_id: f.run || undefined, promo: f.promo.trim() || undefined, website: trap }) }).catch(() => undefined)
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setTried(true); setError('')
    if (missing.length) return
    setBusy(true)
    const sent = await sendLead({
      kind: 'slot_request', hold: hold?.token, area: f.area, run_id: f.run || undefined, slot_type: f.slot, industry: f.industry, quantity: qty,
      config: campaignConfig(card, area?.name ?? '', qty, need),
      landing_page: f.landing, months: f.months, promo: f.promo.trim() || undefined, referral: f.referral.trim().toUpperCase() || undefined, name: f.name, business_name: f.business, email: f.email, phone: f.phone,
      message: [need === 'delivery' ? 'Delivery only: brings printed pieces.' : f.artwork === 'ready' ? 'Artwork: print-ready file on hand.' : f.artwork === 'self' ? 'Artwork: making it with the designer on the site.' : 'Artwork: needs help with design.', ours && !taken && PICKED_MESSAGE, f.message].filter(Boolean).join(' '),
      service: site.slot_types.find((t) => t.id === f.slot)?.name, consent_marketing: consent, website: trap, turnstile: token,
    })
    setBusy(false)
    if (sent.ok) forget()
    if (sent.ok && sent.token) router.push(`/my-request/${sent.token}?sent=1`)
    else setError(sent.message ?? 'We could not send that just now. Try again in a moment.')
  }

  return (
    <form onSubmit={submit} noValidate className="relative grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_360px] lg:gap-8" data-testid="request-form">
      <div className="min-w-0 space-y-5">
        <CaptureForm form="slot_request" />
        <Step n={1} title="Your run" lead="Where, when and how many doors.">
          {ours && area && run && !taken && !full && <p role="status" className="rounded-xl bg-brand-light p-4 text-[0.9375rem] leading-relaxed text-black md:col-span-2" data-testid="picked">{pickedNote(area.name, runDate(run.run_date))}</p>}
          <div>
            <label className={label} htmlFor="rq-area">Area</label>
            <select id="rq-area" className={input} value={f.area} onChange={(e) => { setF((p) => ({ ...p, hand: true, area: e.target.value, run: '' })); emitTrack({ k: 'area', d: { area: e.target.value } }) }}>
              <option value="">Choose an area</option>
              {site.areas.map((a) => <option key={a.slug} value={a.slug}>{a.name}</option>)}
            </select>
          </div>
          <div>
            <label className={label} htmlFor="rq-industry">Your industry</label>
            <select id="rq-industry" className={input} value={f.industry} onChange={(e) => setIndustry(e.target.value)}>
              <option value="">Choose your industry</option>
              {site.industries.map((i) => <option key={i.id} value={i.id}>{i.name}{run && isTaken(run, i.id, hold) ? ' (taken on this run)' : ''}</option>)}
            </select>
          </div>
          <div>
            <label className={label} htmlFor="rq-run">Run date</label>
            <select id="rq-run" className={input} value={f.run} disabled={!area} onChange={(e) => { setF((p) => ({ ...p, hand: true, run: e.target.value })); emitTrack({ k: 'run_pick' }) }}>
              <option value="">{area ? (area.runs.length ? 'Choose a run date' : 'No dates yet, we will suggest one') : 'Choose an area first'}</option>
              {area?.runs.map((r) => <option key={r.id} value={r.id}>{runDate(r.run_date)} ({isFull(r, hold) ? 'full, waitlist' : isTaken(r, f.industry, hold) ? 'industry taken' : hold?.run_id === r.id ? 'held for you' : `${r.open_slots} of ${r.capacity} open`})</option>)}
            </select>
          </div>
          <div>
            <label className={label} htmlFor="rq-qty">How many doors</label>
            <input id="rq-qty" className={input} type="number" inputMode="numeric" min={card.qty_min} max={card.qty_max} step={card.qty_step} value={f.quantity} onChange={set('quantity')} />
            <p className={hint}>From {card.qty_min.toLocaleString('en-CA')} to {card.qty_max.toLocaleString('en-CA')}</p>
          </div>
          <Availability site={site} area={area} run={run} industry={f.industry} who={f} bot={token} hold={hold} onPick={(a, r) => setF((p) => ({ ...p, hand: true, area: a, run: r }))} />
        </Step>
        <Step n={2} title="Your piece" lead={need === 'delivery' ? 'Send us the printed pieces before the run date.' : 'No artwork yet is fine. You approve a proof before we print.'}>
          <fieldset className="min-w-0 md:col-span-2">
            <legend className={label}>What do you need</legend>
            <div className="flex flex-wrap gap-2">{([['both', 'Print and deliver'], ['delivery', 'Delivery only, I have the pieces']] as const).map(([v, l]) => <Choice key={v} name="need" value={v} on={need === v} onChange={set('need')}>{l}</Choice>)}</div>
            <p className={hint}>Printing only? <Link href="/#calculator" className="underline">Price it in the calculator</Link> and send it from there.</p>
          </fieldset>
          <fieldset className="min-w-0">
            <legend className={label}>Slot type</legend>
            <div className="flex flex-wrap gap-2">{site.slot_types.map((t) => <Choice key={t.id} name="slot" value={t.id} on={f.slot === t.id} onChange={set('slot')}>{t.name}</Choice>)}</div>
          </fieldset>
          {need === 'both' && <fieldset className="min-w-0">
            <legend className={label}>Artwork</legend>
            <div className="flex flex-wrap gap-2">{[['ready', 'I have print-ready artwork'], ['help', 'I need help with design'], ['self', 'I will make it with your designer']].map(([v, l]) => <Choice key={v} name="artwork" value={v!} on={f.artwork === v} onChange={set('artwork')}>{l}</Choice>)}</div>
          </fieldset>}
          <label className="flex min-h-[44px] cursor-pointer items-center gap-3 text-[0.9375rem] text-black/80 md:col-span-2">
            <input type="checkbox" checked={f.landing} onChange={(e) => setF((p) => ({ ...p, landing: e.target.checked }))} className="h-5 w-5 shrink-0 accent-[var(--brand-dark)]" />
            <span>Add a campaign landing page for the QR code on my piece.</span>
          </label>
          <details className="qa group rounded-xl border border-black/10 md:col-span-2" open={!!(initialPromo || initialReferral) || undefined}>
            <summary className="flex min-h-[48px] cursor-pointer list-none items-center justify-between gap-3 px-4 py-2.5 font-semibold text-black [&::-webkit-details-marker]:hidden">More than one month, or a code<ChevronDown className="h-5 w-5 shrink-0 text-brand-dark transition-transform duration-200 group-open:rotate-180" aria-hidden="true" /></summary>
            <div className="grid gap-5 px-4 pb-5 pt-2 md:grid-cols-2">
              <div className="md:col-span-2">
                <label className={label} htmlFor="rq-months">How many months</label>
                <select id="rq-months" className={input} value={f.months} onChange={set('months')}>
                  {[1, 2, 3, 6, 12].filter((n) => n <= (Number(site.settings.campaign_months_max) || 12)).map((n) => <option key={n} value={String(n)}>{n === 1 ? 'One run' : `${n} months, one run a month`}</option>)}
                </select>
                <p className={hint}>{saving > 0 ? `${f.months} slots in one campaign save ${saving} percent on each slot.` : tiers[0] ? `Book ${tiers[0][0]} months or more and each slot costs less.` : 'We place one slot on the first open run of each month.'} <a href="/bundles" className="underline">How bundles work</a></p>
              </div>
              <div>
                <label className={label} htmlFor="rq-promo">Promo code (optional)</label>
                <input id="rq-promo" className={`${input} uppercase`} maxLength={24} value={f.promo} onChange={set('promo')} />
              </div>
              <div>
                <label className={label} htmlFor="rq-referral">Referral code (optional)</label>
                <input id="rq-referral" className={`${input} uppercase`} maxLength={12} value={f.referral} onChange={set('referral')} data-testid="rq-referral" />
                <p className={hint}>A business that sent you to us gave you a code. <a href="/partners" className="underline">Our referral program</a></p>
              </div>
            </div>
          </details>
        </Step>
        <Step n={3} title="Who do we reply to" lead="A person reads this and answers. Nothing is charged now.">
          <div><label className={label} htmlFor="rq-name">Your name</label><input id="rq-name" name="name" className={input} autoComplete="name" value={f.name} onChange={set('name')} /></div>
          <div><label className={label} htmlFor="rq-business">Business name</label><input id="rq-business" className={input} autoComplete="organization" value={f.business} onChange={set('business')} /></div>
          <div><label className={label} htmlFor="rq-email">Email</label><input id="rq-email" name="email" className={input} type="email" autoComplete="email" inputMode="email" value={f.email} onChange={set('email')} onBlur={saveDraft} /><AppleRelayNote inputId="rq-email" className="text-xs text-gray-600" /><p className={hint}>If you do not finish, we send one reminder email with a link back.</p></div>
          <div><label className={label} htmlFor="rq-phone">Phone (optional)</label><input id="rq-phone" name="phone" className={input} type="tel" autoComplete="tel" value={f.phone} onChange={set('phone')} /></div>
          <div className="md:col-span-2"><label className={label} htmlFor="rq-message">Anything we should know (optional)</label><textarea id="rq-message" className={input} rows={3} value={f.message} onChange={set('message')} /></div>
          <div className="md:col-span-2"><Consent id="rq-consent" checked={consent} onChange={setConsent} /></div>
        </Step>
      </div>
      <aside className="min-w-0 rounded-3xl bg-black p-5 text-white shadow-2xl shadow-black/20 sm:p-6 lg:sticky lg:top-20" aria-label="Your request so far" data-testid="request-summary">
        <div className="flex items-center gap-4">
          {run && <DateTile iso={run.run_date} dark />}
          <div className="min-w-0"><p className="font-display text-xl font-extrabold leading-tight">{area ? area.name : 'Your slot'}</p><p className="text-sm text-white/70">{run ? runDate(run.run_date) : area ? 'Pick a run date' : 'Pick an area to see dates'}</p></div>
        </div>
        {run && <div className="mt-4 [&_i]:bg-white/85 [&_i.bg-brand\/35]:bg-white/20"><SlotMeter open={run.open_slots} capacity={run.capacity} /><p className="mt-2 text-sm text-white/70">{run.open_slots} of {run.capacity} slots left. {industry && f.industry !== 'other' ? (taken ? `${industry} is taken on this run.` : `${industry} is available: it would be yours alone.`) : 'One business per industry.'}</p></div>}
        <div className="mt-4 border-t border-white/15 pt-4" aria-live="polite">
          {price ? (<>
            <div className="flex items-end justify-between gap-3"><p className="text-sm text-white/70">{need === 'delivery' ? 'Estimate, delivery only' : 'Estimate, printed and delivered'}</p><p className="font-display text-4xl font-extrabold leading-none"><span key={price.total} className="stat-value">{money(price.total)}</span></p></div>
            <dl className="mt-3 text-sm">{[...(need === 'both' ? [[`Printing ${qty.toLocaleString('en-CA')} pieces`, money(price.printPrice)]] : []), [`Delivery in ${area!.name}`, money(price.distPrice)], ...(price.bundleDiscount > 0 ? [['Bundle discount', `-${money(price.bundleDiscount)}`]] : [])].map(([k, v]) => <div key={k} className="flex justify-between gap-3 py-1 text-white/75"><dt>{k}</dt><dd className="font-semibold tabular-nums text-white">{v}</dd></div>)}</dl>
            <p className="mt-2 text-xs leading-relaxed text-white/60">{need === 'both' && '4 x 9 inch, full colour, both sides. '}{setting(site, 'estimate_note')}</p>
          </>) : <p className="text-sm text-white/70">Pick an area and a number of doors to see a price.</p>}
        </div>
        <Trap value={trap} onChange={setTrap} />
        <div className="mt-4"><Turnstile onToken={setToken} /></div>
        <button type="submit" disabled={busy} title={busy ? 'One moment: this is still working.' : undefined} className={`${btn} mt-1 min-h-[52px] w-full disabled:opacity-60`}>{busy ? 'Sending your request' : 'Send slot request'}</button>
        <p className="mt-2 text-center text-xs text-white/60">Free to send. It books nothing.</p>
        <div aria-live="polite" className="mt-3 text-sm empty:hidden">
          {tried && missing.length > 0 && (<div className="rounded-xl bg-white p-4 text-black"><p className="font-semibold">Still needed:</p><ul className="mt-1 list-disc pl-5 text-mid">{missing.map((m) => <li key={m}>{m}</li>)}</ul></div>)}
          {error && <p role="alert" className="rounded-xl bg-white p-4 font-semibold text-red-700">{error}</p>}
        </div>
      </aside>
    </form>
  )
}

const hint = 'mt-1.5 text-sm text-mid'
function Step({ n, title, lead, children }: { n: number; title: string; lead: string; children: ReactNode }) {
  return (
    <section aria-label={title} className="rounded-3xl border border-black/10 bg-white p-5 shadow-[0_10px_30px_-24px_rgb(0_0_0/0.4)] sm:p-7">
      <div className="flex items-center gap-4"><span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-black font-display text-lg font-extrabold text-white">{n}</span><div className="min-w-0"><h2 className="font-display text-xl font-extrabold leading-tight text-black">{title}</h2><p className="text-[0.9375rem] text-mid">{lead}</p></div></div>
      <div className="mt-5 grid gap-5 md:grid-cols-2">{children}</div>
    </section>
  )
}
function Choice({ name, value, on, onChange, children }: { name: string; value: string; on: boolean; onChange: (e: React.ChangeEvent<HTMLInputElement>) => void; children: ReactNode }) {
  return (
    <label className={`flex min-h-[48px] cursor-pointer items-center gap-2 rounded-xl border-2 px-4 py-2 text-[0.9375rem] font-semibold has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-brand ${on ? 'border-brand-dark bg-brand-light text-brand-deep' : 'border-black/10 bg-white text-mid hover:border-black/35'}`}>
      <input type="radio" name={name} value={value} checked={on} onChange={onChange} className="sr-only" />{children}
    </label>
  )
}
