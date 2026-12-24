'use client'

import { CircleCheck } from 'lucide-react'
import { useEffect, useState } from 'react'
import { onColour } from '@/features/design/colour'
import { resetBotCheck, Trap, Turnstile } from '@/features/site/forms'

const input = 'mt-1.5 w-full rounded-xl border border-black/20 bg-white px-4 py-3 text-base text-black focus:border-brand-dark focus:outline-none focus:ring-2 focus:ring-brand/25'
const label = 'block text-sm font-semibold text-black'
const post = (slug: string, body: unknown) => fetch(`/api/page/${slug}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), keepalive: true })

/** Counts the visit once and each tap on Call or Directions. No cookie, nothing stored in the browser. */
export function LandingCounter({ slug }: { slug: string }) {
  useEffect(() => {
    void post(slug, { k: 'view' }).catch(() => undefined)
    const tap = (e: MouseEvent) => { const k = (e.target as Element | null)?.closest?.('[data-tap]')?.getAttribute('data-tap'); if (k) void post(slug, { k }).catch(() => undefined) }
    document.addEventListener('click', tap)
    return () => document.removeEventListener('click', tap)
  }, [slug])
  return null
}

export function LandingForm({ slug, business, consent, colour }: { slug: string; business: string; consent: string; colour: string }) {
  const [f, setF] = useState({ name: '', email: '', phone: '', message: '' }), [ok, setOk] = useState(false), [trap, setTrap] = useState(''), [bot, setBot] = useState('')
  const [state, setState] = useState<'' | 'busy' | 'sent'>(''), [error, setError] = useState('')
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setF((p) => ({ ...p, [k]: e.target.value }))
  async function send(e: React.FormEvent) {
    e.preventDefault()
    const problem = !f.name.trim() ? 'Add your name.' : !f.email.trim() && !f.phone.trim() ? 'Add an email address or a phone number, so they can answer.' : !ok ? 'Tick the box so they may answer you.' : ''
    setError(problem); if (problem) return
    setState('busy')
    try {
      const r = await post(slug, { ...f, consent: ok, website: trap, turnstile: bot }), j = (await r.json().catch(() => null)) as { ok?: boolean; message?: string } | null
      resetBotCheck()
      if (r.ok && j?.ok) setState('sent'); else { setState(''); setError(j?.message ?? 'That did not send. Try again in a moment.') }
    } catch { resetBotCheck(); setState(''); setError('We could not reach the page. Check your connection and try again.') }
  }
  if (state === 'sent') return <div role="status" className="mt-6 flex items-start gap-3" data-testid="landing-sent"><CircleCheck aria-hidden="true" className="mt-0.5 size-6 shrink-0 text-emerald-700" /><p className="text-lg font-semibold">Sent. {business} has your message and answers you directly.</p></div>
  return (
    <form onSubmit={send} noValidate className="relative mt-6 space-y-4" data-testid="landing-form">
      <div><label className={label} htmlFor="lf-name">Your name</label><input id="lf-name" className={input} autoComplete="name" maxLength={120} value={f.name} onChange={set('name')} /></div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div><label className={label} htmlFor="lf-email">Email</label><input id="lf-email" type="email" className={input} autoComplete="email" maxLength={254} value={f.email} onChange={set('email')} /></div>
        <div><label className={label} htmlFor="lf-phone">Phone</label><input id="lf-phone" type="tel" className={input} autoComplete="tel" maxLength={32} value={f.phone} onChange={set('phone')} /></div>
      </div>
      <div><label className={label} htmlFor="lf-message">Message (optional)</label><textarea id="lf-message" rows={3} className={input} maxLength={2000} value={f.message} onChange={set('message')} /></div>
      <label className="flex min-h-[44px] items-start gap-3 text-sm leading-relaxed text-black/75"><input type="checkbox" checked={ok} onChange={(e) => setOk(e.target.checked)} className="mt-0.5 size-5 shrink-0" style={{ accentColor: colour }} /><span>{consent} <a href="/privacy" className="underline">Privacy policy</a></span></label>
      <Trap value={trap} onChange={setTrap} />
      <Turnstile onToken={setBot} />
      {error && <p role="alert" className="text-sm font-semibold text-red-700">{error}</p>}
      <button type="submit" disabled={state === 'busy'} title={state === 'busy' ? 'One moment: this is still working.' : undefined} className="inline-flex min-h-[52px] w-full items-center justify-center rounded-2xl px-6 text-base font-semibold ring-1 ring-inset ring-black/10 transition-transform duration-150 active:scale-[0.98] disabled:opacity-60 motion-reduce:transition-none" style={{ backgroundColor: colour, color: onColour(colour) }}>{state === 'busy' ? 'Sending' : 'Send message'}</button>
    </form>
  )
}
