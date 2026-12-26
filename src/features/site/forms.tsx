'use client'

import { useEffect, useRef, useState, type HTMLAttributes } from 'react'
import { emitTrack } from '@almash/kit/track/emit'
import { captureSent } from '@almash/kit/leads/capture'

// What every public form shares: the bot check, the hidden trap field, the consent line, and one way to send.

declare global { interface Window { turnstile?: { render(el: HTMLElement, o: Record<string, unknown>): string; reset(id?: string): void } } }

let keyRequest: Promise<string> | null = null
/** The site key is asked of the server when a form opens (GET /api/public-config), never built into the page. */
const siteKey = (): Promise<string> => (keyRequest ??= fetch('/api/public-config').then((r) => (r.ok ? r.json() : { turnstileSiteKey: '' })).then((j: { turnstileSiteKey?: string }) => j.turnstileSiteKey ?? '').catch(() => { keyRequest = null; return '' }))

/** An answer works once. After every send (done or refused) the widget asks for a fresh one, and the form's stored answer
 *  is cleared until it arrives, so a second try never sends a spent answer. */
export function resetBotCheck(): void {
  if (typeof window === 'undefined') return
  try { window.turnstile?.reset() } catch { /* no widget drawn */ }
  window.dispatchEvent(new Event('adr-bot-reset'))
}

/** Cloudflare Turnstile. Renders nothing when no site key is set (local and tests). */
export function Turnstile({ onToken }: { onToken: (t: string) => void }) {
  const [turnstileKey, setKey] = useState('')
  useEffect(() => { let live = true; void siteKey().then((k) => { if (live) setKey(k) }); return () => { live = false } }, [])
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => { const clear = () => onToken(''); window.addEventListener('adr-bot-reset', clear); return () => window.removeEventListener('adr-bot-reset', clear) }, [onToken])
  useEffect(() => {
    if (!turnstileKey || !ref.current) return
    const el = ref.current
    let done = false
    const draw = () => { if (!done && window.turnstile) { done = true; window.turnstile.render(el, { sitekey: turnstileKey, callback: onToken, 'expired-callback': () => onToken('') }) } }
    if (window.turnstile) draw()
    else {
      const s = document.createElement('script')
      s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'; s.async = true; s.onload = draw
      document.head.appendChild(s)
    }
    return () => { done = true }
  }, [turnstileKey, onToken])
  return turnstileKey ? <div ref={ref} className="min-h-[65px]" /> : null
}

/** A field people never see. A bot that fills it is dropped by the server. */
export function Trap({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <div aria-hidden="true" className="absolute left-[-9999px] h-0 w-0 overflow-hidden">
      <label>Website<input type="text" name="website" tabIndex={-1} autoComplete="off" value={value} onChange={(e) => onChange(e.target.value)} /></label>
    </div>
  )
}

export function Consent({ checked, onChange, id }: { checked: boolean; onChange: (v: boolean) => void; id: string }) {
  return (
    <label htmlFor={id} className="flex items-start gap-3 text-sm text-mid">
      <input id={id} type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="mt-1 h-4 w-4 shrink-0 accent-[var(--brand)]" />
      <span>Send me AdRunners tips and offers by email. You can unsubscribe with one click. See our <a href="/privacy" className="underline">privacy policy</a>.</span>
    </label>
  )
}

/** What stands in the place of a form that was sent. The form was tall and this is short, so on a phone the page would be left at its foot:
 *  this comes into view, and a screen reader goes on from here. */
export function SentNotice({ className = '', ...p }: HTMLAttributes<HTMLDivElement> & { 'data-testid'?: string }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    el.focus({ preventScroll: true })
    const at = el.getBoundingClientRect()
    if (at.top < 80 || at.bottom > window.innerHeight - 80) el.scrollIntoView({ block: 'center' })
  }, [])
  return <div ref={ref} role="status" tabIndex={-1} className={`outline-none ${className}`} {...p} />
}

export interface SendResult { ok: boolean; message?: string; number?: string | null; token?: string | null }
/** Posts a form to this site's own capture endpoint. Failures come back as a plain sentence, never raw server text. */
export async function sendLead(body: Record<string, unknown>): Promise<SendResult> {
  try {
    const res = await fetch('/api/lead', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...body, path: window.location.pathname }) })
    const data = (await res.json().catch(() => null)) as SendResult | null
    resetBotCheck()
    if (res.ok && data?.ok) { captureSent(String(body.kind)); emitTrack({ k: 'form_sent', d: { kind: String(body.kind) } }); return data }
    return { ok: false, message: data?.message ?? 'We could not send that just now. Try again in a moment, or email us.' }
  } catch {
    resetBotCheck()
    return { ok: false, message: 'We could not reach the site. Check your connection and try again.' }
  }
}
