'use client'

import { AppleRelayNote } from '@almash/kit/forms/relay-note';
import { useState } from 'react'
import { useKept } from '@almash/kit/forms/keep'
import { CaptureForm } from '@almash/kit/leads/capture'
import { Consent, sendLead, SentNotice, Trap, Turnstile } from './forms'
import { btn } from './Parts'
import { useSite } from './SiteContext'

const field = 'min-h-[48px] w-full rounded-xl border border-border bg-white px-4 text-base text-black focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/15'
/** The short form on a place page without a run: a lead tagged with the place and the service asked for. */
export function PlaceLeadForm({ place, service }: { place: string; service: string }) {
  const { me } = useSite()
  const [f, setF, forget] = useKept('place-lead', { name: me.name, email: me.email, business: me.business })
  const [consent, setConsent] = useState(false)
  const [trap, setTrap] = useState('')
  const [token, setToken] = useState('')
  const [state, setState] = useState<{ busy: boolean; ok?: boolean; message?: string }>({ busy: false })
  const missing = [!f.name.trim() && 'your name', !/^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(f.email.trim()) && 'a valid email address'].filter(Boolean)
  async function send(e: React.FormEvent) {
    e.preventDefault()
    if (missing.length) return setState({ busy: false, ok: false, message: `Still needed: ${missing.join(', ')}.` })
    setState({ busy: true })
    const r = await sendLead({ kind: 'place_lead', name: f.name, email: f.email, business_name: f.business, service, message: `Asked for a run in ${place} (${service}).`, consent_marketing: consent, website: trap, turnstile: token })
    if (r.ok) forget()
    setState({ busy: false, ok: r.ok, message: r.ok ? `Thanks. We will write to you when a run opens in ${place}.` : r.message })
  }
  if (state.ok) return <SentNotice className="mt-3 text-sm font-medium text-emerald-800">{state.message}</SentNotice>
  return (
    <form onSubmit={send} noValidate className="relative mt-3 space-y-3">
      <CaptureForm form="place_lead" />
      <div><label htmlFor="pl-name" className="mb-1 block text-sm font-semibold text-black">Your name</label><input id="pl-name" name="name" autoComplete="name" maxLength={120} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} className={field} /></div>
      <div><label htmlFor="pl-email" className="mb-1 block text-sm font-semibold text-black">Email address</label><input id="pl-email" name="email" type="email" autoComplete="email" maxLength={254} value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} className={field} /><AppleRelayNote inputId="pl-email" className="text-xs text-gray-600" /></div>
      <div><label htmlFor="pl-business" className="mb-1 block text-sm font-semibold text-black">Business name (optional)</label><input id="pl-business" autoComplete="organization" maxLength={160} value={f.business} onChange={(e) => setF({ ...f, business: e.target.value })} className={field} /></div>
      <Consent id="pl-consent" checked={consent} onChange={setConsent} />
      <Trap value={trap} onChange={setTrap} />
      <Turnstile onToken={setToken} />
      {state.message && <p role="alert" className="text-sm font-semibold text-red-700">{state.message}</p>}
      <button type="submit" disabled={state.busy} title={state.busy ? 'One moment: this is still working.' : undefined} className={`${btn} w-full disabled:opacity-60`}>{state.busy ? 'Sending' : `Ask for a run in ${place}`}</button>
    </form>
  )
}
