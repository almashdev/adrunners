'use client'

import { AppleRelayNote } from '@almash/kit/forms/relay-note';
import { useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { emitTrack } from '@almash/kit/track/emit'
import { Consent, sendLead, Trap, Turnstile } from '@/features/site/forms'
import { useSite } from '@/features/site/SiteContext'
import { calcDistPrice } from '@/lib/pricing'
import { Availability } from '@/features/waitlist/Availability'
import { isFull, isTaken, type Hold } from '@/features/waitlist/rules'
import { runDate } from './OpenRuns'

// The slot request: area, slot type, run date, industry, quantity and who to reply to. What is missing is listed
// beside the send button and nothing typed is lost. The database has the last word (a full run, a taken industry).
const input = 'w-full rounded-xl border-[1.5px] border-border bg-white px-4 py-3 text-sm font-medium text-black placeholder:text-mid/70 transition-all duration-150 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/15 hover:border-mid/60'
const label = 'mb-1.5 block text-sm font-semibold text-black'

export function RequestForm({ initialArea, initialRun, initialPromo = '', initialReferral = '', initial = {}, hold = null }: { initialArea: string; initialRun: string; initialPromo?: string; initialReferral?: string; initial?: Partial<Record<'slot' | 'industry' | 'quantity' | 'name' | 'business' | 'email' | 'phone', string>> & { landing?: boolean }; hold?: (Hold & { token: string }) | null }) {
  const { site, card } = useSite()
  const router = useRouter()
  const [f, setF] = useState({ area: site.areas.some((a) => a.slug === initialArea) ? initialArea : '', run: initialRun, slot: site.slot_types[0]?.id ?? '', industry: '',
    quantity: '2500', artwork: 'ready', months: '1', promo: initialPromo.toUpperCase().slice(0, 24), referral: initialReferral.slice(0, 12), landing: false, name: '', business: '', email: '', phone: '', message: '', ...initial })
  const [trap, setTrap] = useState('')
  const [consent, setConsent] = useState(false)
  const [token, setToken] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [tried, setTried] = useState(false)
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF((p) => ({ ...p, [k]: e.target.value }))

  const area = site.areas.find((a) => a.slug === f.area)
  const run = area?.runs.find((r) => r.id === f.run)
  const qty = Math.round(Number(f.quantity))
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
  const tiers = (Array.isArray(site.settings.bundle_tiers) ? site.settings.bundle_tiers : []) as unknown as Array<[number, number]>
  const saving = tiers.filter(([n]) => Number(f.months) >= n).reduce((m, [, bp]) => Math.max(m, bp), 0) / 100
  const delivery = area && Number.isFinite(qty) && qty > 0 ? calcDistPrice(card, qty, [area.name], Object.keys(card.freq_mult)[0] ?? '') : null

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
      config: { tab: 'Distribution', areas: area ? [area.name] : [], distQuantity: qty, frequency: Object.keys(card.freq_mult)[0] },
      landing_page: f.landing, months: f.months, promo: f.promo.trim() || undefined, referral: f.referral.trim().toUpperCase() || undefined, name: f.name, business_name: f.business, email: f.email, phone: f.phone,
      message: [f.artwork === 'ready' ? 'Artwork: print-ready file on hand.' : f.artwork === 'self' ? 'Artwork: making it with the designer on the site.' : 'Artwork: needs help with design.', f.message].filter(Boolean).join(' '),
      service: site.slot_types.find((t) => t.id === f.slot)?.name, consent_marketing: consent, website: trap, turnstile: token,
    })
    setBusy(false)
    if (sent.ok && sent.token) router.push(`/my-request/${sent.token}?sent=1`)
    else setError(sent.message ?? 'We could not send that just now. Try again in a moment.')
  }

  return (
    <form onSubmit={submit} noValidate className="relative grid gap-5 md:grid-cols-2" data-testid="request-form">
      <div>
        <label className={label} htmlFor="rq-area">Area</label>
        <select id="rq-area" className={input} value={f.area} onChange={(e) => { setF((p) => ({ ...p, area: e.target.value, run: '' })); emitTrack({ k: 'area', d: { area: e.target.value } }) }}>
          <option value="">Choose an area</option>
          {site.areas.map((a) => <option key={a.slug} value={a.slug}>{a.name}</option>)}
        </select>
      </div>
      <div>
        <label className={label} htmlFor="rq-run">Run date</label>
        <select id="rq-run" className={input} value={f.run} disabled={!area} onChange={(e) => { set('run')(e); emitTrack({ k: 'run_pick' }) }}>
          <option value="">{area ? (area.runs.length ? 'Choose a run date' : 'No dates yet, we will suggest one') : 'Choose an area first'}</option>
          {area?.runs.map((r) => <option key={r.id} value={r.id}>{runDate(r.run_date)} ({isFull(r, hold) ? 'full, waitlist open' : isTaken(r, f.industry, hold) ? 'your industry is taken' : hold?.run_id === r.id ? 'held for you' : `${r.open_slots} of ${r.capacity} slots open`})</option>)}
        </select>
      </div>
      <fieldset>
        <legend className={label}>Slot type</legend>
        <div className="flex flex-wrap gap-2">
          {site.slot_types.map((t) => (
            <label key={t.id} className={`flex min-h-[44px] cursor-pointer items-center rounded-xl border-[1.5px] px-4 text-sm font-semibold ${f.slot === t.id ? 'border-brand bg-brand-light text-black' : 'border-border bg-white text-mid'}`}>
              <input type="radio" name="slot" value={t.id} checked={f.slot === t.id} onChange={set('slot')} className="sr-only" />{t.name}
            </label>
          ))}
        </div>
      </fieldset>
      <div>
        <label className={label} htmlFor="rq-industry">Your industry</label>
        <select id="rq-industry" className={input} value={f.industry} onChange={set('industry')}>
          <option value="">Choose your industry</option>
          {site.industries.map((i) => <option key={i.id} value={i.id}>{i.name}{run && isTaken(run, i.id, hold) ? ' (taken on this run)' : ''}</option>)}
        </select>
      </div>
      <Availability site={site} area={area} run={run} industry={f.industry} who={f} bot={token} hold={hold} onPick={(a, r) => setF((p) => ({ ...p, area: a, run: r }))} />
      <div>
        <label className={label} htmlFor="rq-qty">How many doors</label>
        <input id="rq-qty" className={input} type="number" inputMode="numeric" min={card.qty_min} max={card.qty_max} step={card.qty_step} value={f.quantity} onChange={set('quantity')} />
        {delivery !== null && <p className="mt-1.5 text-sm text-mid">Delivery estimate for {area?.name}: ${delivery.toLocaleString('en-CA')}. Printing is priced on top.</p>}
      </div>
      <div>
        <label className={label} htmlFor="rq-months">How many months</label>
        <select id="rq-months" className={input} value={f.months} onChange={set('months')}>
          {[1, 2, 3, 6, 12].filter((n) => n <= (Number(site.settings.campaign_months_max) || 12)).map((n) => <option key={n} value={String(n)}>{n === 1 ? 'One run' : `${n} months, one run a month`}</option>)}
        </select>
        <p className="mt-1.5 text-sm text-mid">{saving > 0 ? `${f.months} slots in one campaign save ${saving} percent on each slot.` : 'Book two months or more and each slot costs less.'} <a href="/bundles" className="underline">How bundles work</a></p>
      </div>
      <div>
        <label className={label} htmlFor="rq-promo">Promo code (optional)</label>
        <input id="rq-promo" className={`${input} uppercase`} maxLength={24} value={f.promo} onChange={set('promo')} />
      </div>
      <div>
        <label className={label} htmlFor="rq-referral">Referral code (optional)</label>
        <input id="rq-referral" className={`${input} uppercase`} maxLength={12} value={f.referral} onChange={set('referral')} data-testid="rq-referral" />
        <p className="mt-1.5 text-sm text-mid">A business that sent you to us gave you a code. <a href="/partners" className="underline">Our referral program</a></p>
      </div>
      <fieldset>
        <legend className={label}>Artwork</legend>
        <div className="flex flex-wrap gap-2">
          {[['ready', 'I have print-ready artwork'], ['help', 'I need help with design'], ['self', 'I will make it with your designer']].map(([v, l]) => (
            <label key={v} className={`flex min-h-[44px] cursor-pointer items-center rounded-xl border-[1.5px] px-4 text-sm font-semibold ${f.artwork === v ? 'border-brand bg-brand-light text-black' : 'border-border bg-white text-mid'}`}>
              <input type="radio" name="artwork" value={v} checked={f.artwork === v} onChange={set('artwork')} className="sr-only" />{l}
            </label>
          ))}
        </div>
      </fieldset>
      <div><label className={label} htmlFor="rq-name">Your name</label><input id="rq-name" className={input} autoComplete="name" value={f.name} onChange={set('name')} /></div>
      <div><label className={label} htmlFor="rq-business">Business name</label><input id="rq-business" className={input} autoComplete="organization" value={f.business} onChange={set('business')} /></div>
      <div><label className={label} htmlFor="rq-email">Email</label><input id="rq-email" className={input} type="email" autoComplete="email" value={f.email} onChange={set('email')} onBlur={saveDraft} /><AppleRelayNote inputId="rq-email" className="text-xs text-gray-600" /><p className="mt-1 text-xs text-black/70">If you do not finish, we send one reminder email with a link back.</p></div>
      <div><label className={label} htmlFor="rq-phone">Phone (optional)</label><input id="rq-phone" className={input} type="tel" autoComplete="tel" value={f.phone} onChange={set('phone')} /></div>
      <div className="md:col-span-2"><label className={label} htmlFor="rq-message">Anything we should know (optional)</label><textarea id="rq-message" className={input} rows={3} value={f.message} onChange={set('message')} /></div>
      <label className="flex items-start gap-3 text-sm text-mid md:col-span-2">
        <input type="checkbox" checked={f.landing} onChange={(e) => setF((p) => ({ ...p, landing: e.target.checked }))} className="mt-1 h-4 w-4 shrink-0 accent-[var(--brand)]" />
        <span>Add a campaign landing page for the QR code on my piece.</span>
      </label>
      <div className="md:col-span-2"><Consent id="rq-consent" checked={consent} onChange={setConsent} /></div>
      <Trap value={trap} onChange={setTrap} />
      <div className="md:col-span-2"><Turnstile onToken={setToken} /></div>
      <div className="flex flex-col gap-3 md:col-span-2 md:flex-row md:items-start">
        <button type="submit" disabled={busy} title={busy ? 'One moment: this is still working.' : undefined} className="btn btn--primary btn-shimmer inline-flex min-h-[52px] items-center justify-center rounded-xl bg-brand-dark px-8 py-3 font-semibold text-white transition-colors hover:bg-brand-deep disabled:opacity-60">
          {busy ? 'Sending your request' : 'Send slot request'}
        </button>
        <div aria-live="polite" className="text-sm">
          {tried && missing.length > 0 && (<><p className="font-semibold text-black">Still needed:</p><ul className="list-disc pl-5 text-mid">{missing.map((m) => <li key={m}>{m}</li>)}</ul></>)}
          {error && <p role="alert" className="font-semibold text-red-700">{error}</p>}
        </div>
      </div>
    </form>
  )
}
