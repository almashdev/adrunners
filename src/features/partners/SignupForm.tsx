'use client'

import { AppleRelayNote } from '@almash/kit/forms/relay-note';
import { useState } from 'react'
import { sendLead, SentNotice, Trap, Turnstile } from '@/features/site/forms'
import { PlaceInput } from '@/features/forms/AddressFill'
import { PARTNER_KINDS } from './model'

// The referral program's sign-up (0055): a pending partner for an Admin to approve. What is missing is listed beside
// the send button and nothing typed is lost.
const input = 'w-full rounded-xl border-[1.5px] border-border bg-white px-4 py-3 text-base font-medium text-black placeholder:text-mid/70 transition-colors duration-150 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/15'
const label = 'mb-1.5 block text-sm font-semibold text-black'

export function PartnerSignupForm() {
  const [f, setF] = useState({ partner_kind: '', business_name: '', name: '', email: '', phone: '', city: '', message: '' })
  const [trap, setTrap] = useState('')
  const [token, setToken] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [tried, setTried] = useState(false)
  const [sent, setSent] = useState(false)
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF((p) => ({ ...p, [k]: e.target.value }))
  const missing = [!f.partner_kind && 'what kind of business', f.business_name.trim().length < 2 && 'your business name', f.name.trim().length < 2 && 'your name', !/^\S+@\S+\.\S+$/.test(f.email.trim()) && 'your email'].filter(Boolean) as string[]

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setTried(true); setError('')
    if (missing.length) return
    setBusy(true)
    const r = await sendLead({ kind: 'partner_signup', ...f, website: trap, turnstile: token })
    setBusy(false)
    if (r.ok) setSent(true)
    else setError(r.message ?? 'We could not send that just now. Try again in a moment.')
  }

  if (sent) return (
    <SentNotice className="rounded-2xl border border-border bg-cream p-6" data-testid="partner-signup-sent">
      <p className="font-display text-xl font-bold text-black">Thank you. We have your details.</p>
      <p className="mt-2 text-mid">A person on our team checks every sign-up and writes to you by email. Once we approve your business, you get your link, your code, a flyer with a QR code and a private page for your referrals.</p>
    </SentNotice>
  )
  return (
    <form onSubmit={submit} noValidate className="relative grid gap-5 md:grid-cols-2" data-testid="partner-signup-form">
      <Trap value={trap} onChange={setTrap} />
      <div className="md:col-span-2">
        <label className={label} htmlFor="ps-kind">What kind of business</label>
        <select id="ps-kind" className={input} value={f.partner_kind} onChange={set('partner_kind')}>
          <option value="">Choose one</option>
          {Object.entries(PARTNER_KINDS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
      </div>
      <div><label className={label} htmlFor="ps-business">Business name</label><input id="ps-business" className={input} maxLength={120} autoComplete="organization" value={f.business_name} onChange={set('business_name')} /></div>
      <div><label className={label} htmlFor="ps-name">Your name</label><input id="ps-name" className={input} maxLength={120} autoComplete="name" value={f.name} onChange={set('name')} /></div>
      <div><label className={label} htmlFor="ps-email">Email</label><input id="ps-email" type="email" className={input} maxLength={200} autoComplete="email" value={f.email} onChange={set('email')} /><AppleRelayNote inputId="ps-email" className="text-xs text-gray-600" /></div>
      <div><label className={label} htmlFor="ps-phone">Phone (optional)</label><input id="ps-phone" type="tel" className={input} maxLength={40} autoComplete="tel" value={f.phone} onChange={set('phone')} /></div>
      <div className="md:col-span-2"><label className={label} htmlFor="ps-city">City (optional)</label><PlaceInput id="ps-city" className={input} maxLength={80} value={f.city} onValue={(city) => setF((p) => ({ ...p, city }))} /></div>
      <div className="md:col-span-2"><label className={label} htmlFor="ps-note">Anything we should know (optional)</label><textarea id="ps-note" rows={3} className={input} maxLength={1000} value={f.message} onChange={set('message')} /></div>
      <div className="md:col-span-2"><Turnstile onToken={setToken} /></div>
      <div className="md:col-span-2 flex flex-wrap items-center gap-4">
        <button type="submit" disabled={busy} className="inline-flex min-h-[48px] items-center justify-center rounded-xl bg-brand-dark px-6 py-3 font-semibold text-white transition-colors hover:bg-brand-deep disabled:opacity-60" data-testid="ps-submit">{busy ? 'Sending' : 'Send my sign-up'}</button>
        {tried && missing.length > 0 && <p role="alert" className="text-sm font-semibold text-red-700">Still needed: {missing.join(', ')}.</p>}
        {error && <p role="alert" className="text-sm font-semibold text-red-700">{error}</p>}
      </div>
      <p className="md:col-span-2 text-sm text-mid">Signing up is free. Nothing is earned until we approve your business, and a slot earns only once it has run and is paid in full.</p>
    </form>
  )
}
