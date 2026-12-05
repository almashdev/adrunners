'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useCallback, useEffect, useRef, useState } from 'react'
import { MuteButton, buzz, confetti, play as sfx } from '@almash/kit/fx'
import { useSite } from '@/features/site/SiteContext'
import { Consent, resetBotCheck, Trap, Turnstile } from '@/features/site/forms'

// The discount game: pick one of three cards to reveal a discount on a first run. It shows once a visit, after the set
// seconds or when a visitor on a computer moves to leave, never on pages where someone is paying, signing in or filling
// the request form, and never again once played or closed (closing waits a week). The prize is drawn on the server.
const QUIET = /^\/(pay|my-request|account|sign-in|sign-up|reset-password|request|auth|unsubscribe)(\/|$)/
const KEY = 'adr_game'
const read = () => { try { return window.localStorage.getItem(KEY) } catch { return 'off' } }
const write = (v: string) => { try { window.localStorage.setItem(KEY, v) } catch { /* private mode: shows again next visit */ } }
// One random id per browser, so the same device plays once (an address is shared by many people, so it is not used).
const device = () => { try { let d = window.localStorage.getItem('adr_gid'); if (!d) { d = crypto.randomUUID(); window.localStorage.setItem('adr_gid', d) } return d } catch { return undefined } }
const seen = () => { try { return window.sessionStorage.getItem(KEY) === '1' } catch { return true } }
const markSeen = () => { try { window.sessionStorage.setItem(KEY, '1') } catch { /* nothing to keep */ } }

export function GamePopup() {
  const { site } = useSite()
  const path = usePathname() ?? '/'
  const [open, setOpen] = useState(false)
  const [card, setCard] = useState<number | null>(null)
  // the card just picked turns over (a short flip) before the form opens; with reduced motion the form opens at once
  const [flip, setFlip] = useState<number | null>(null)
  const [form, setForm] = useState({ email: '', name: '', phone: '', remind: true, consent: false, website: '', turnstile: '' })
  const [state, setState] = useState<{ busy: boolean; error?: string; won?: { code: string; prize: string; ends_at: string } }>({ busy: false })
  const box = useRef<HTMLDivElement>(null)
  const on = site.settings.game_on !== false
  const delay = Math.max(5, Number(site.settings.game_delay_seconds) || 25) * 1000
  const exit = site.settings.game_exit_intent !== false

  const show = useCallback(() => { if (!seen()) { markSeen(); setOpen(true) } }, [])
  useEffect(() => {
    if (!on) return
    const forced = new URLSearchParams(window.location.search).get('game') === 'show'
    if (forced) { const t = window.setTimeout(() => setOpen(true), 0); return () => window.clearTimeout(t) }
    if (QUIET.test(path) || navigator.webdriver || seen()) return
    const v = read()
    if (v === 'done' || v === 'off' || (v && Number(v) > Date.now())) return
    const t = window.setTimeout(show, delay)
    const leave = (e: MouseEvent) => { if (exit && e.clientY <= 0 && window.matchMedia('(pointer: fine)').matches) show() }
    document.addEventListener('mouseout', leave)
    return () => { window.clearTimeout(t); document.removeEventListener('mouseout', leave) }
  }, [on, path, delay, exit, show])
  useEffect(() => {
    if (!open) return
    box.current?.querySelector<HTMLElement>('button, input')?.focus()
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') close() }
    document.addEventListener('keydown', esc)
    return () => document.removeEventListener('keydown', esc)
  })
  function pick(i: number) {
    sfx('whoosh'); buzz(10)
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches || ['reduced', 'off'].includes(document.documentElement.dataset.motion ?? '')
    if (calm) { setCard(i); return }
    setFlip(i)
    window.setTimeout(() => { sfx('reveal'); setCard(i) }, 650)
  }
  // the win: a sound, a short buzz and a burst of confetti (kit fx: muted with the sound switch, none with reduced motion)
  useEffect(() => { if (state.won) { sfx('win'); buzz(24); confetti({ colors: ['#2b92d9', '#ffffff', '#0d0d0d', '#8fd0f7'], count: 90, y: 0.55 }) } }, [state.won])
  function close() { setOpen(false); if (!state.won) write(String(Date.now() + 7 * 86_400_000)) }
  const onToken = useCallback((t: string) => setForm((f) => ({ ...f, turnstile: t })), [])

  async function play(e: React.FormEvent) {
    e.preventDefault()
    setState({ busy: true })
    try {
      const res = await fetch('/api/game', { method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email: form.email, name: form.name, phone: form.phone, remind: form.remind, consent_marketing: form.consent, website: form.website, turnstile: form.turnstile, path, device: device() }) })
      resetBotCheck()
      const data = (await res.json().catch(() => null)) as { ok: boolean; message?: string; code: string; prize: string; ends_at: string } | null
      if (!res.ok || !data?.ok) { setState({ busy: false, error: data?.message ?? 'The game could not be played just now. Try again in a moment.' }); return }
      write('done')
      setState({ busy: false, won: data })
    } catch { setState({ busy: false, error: 'We could not reach the site. Check your connection and try again.' }) }
  }
  if (!open) return null
  const input = 'mt-1 min-h-[48px] w-full rounded-xl border border-border bg-white px-3 text-black'
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-4 sm:items-center" role="presentation" onClick={(e) => { if (e.target === e.currentTarget) close() }}>
      <div ref={box} role="dialog" aria-modal="true" aria-labelledby="game-h" data-testid="game" className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-2xl bg-white p-6 shadow-xl">
        <div className="flex items-start justify-between gap-4">
          <h2 id="game-h" className="font-display text-2xl font-extrabold text-black">{state.won ? 'You won' : 'Pick a card, win a discount'}</h2>
          <span className="inline-flex items-center gap-1"><MuteButton />
          <button type="button" onClick={close} className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-2xl leading-none text-mid hover:text-black" aria-label="Close the game">×</button></span>
        </div>
        {state.won ? (
          <div className="mt-4 space-y-3" data-testid="game-won">
            <p className="text-black"><strong>{state.won.prize}</strong> with code</p>
            <p className="rounded-xl border-2 border-dashed border-brand bg-brand-light px-4 py-3 text-center font-display text-2xl font-extrabold tracking-wider text-black">{state.won.code}</p>
            <p className="text-sm text-mid">Use it by {new Date(state.won.ends_at).toLocaleDateString('en-CA', { month: 'long', day: 'numeric', timeZone: 'America/Toronto' })}. We emailed it to you too.</p>
            <Link href={`/request?promo=${encodeURIComponent(state.won.code)}`} onClick={() => setOpen(false)} className="inline-flex min-h-[48px] w-full items-center justify-center rounded-xl bg-brand-dark px-6 font-semibold text-white hover:bg-brand-deep">Use it on a slot request</Link>
          </div>
        ) : card === null ? (
          <>
            <p className="mt-2 text-sm text-mid">One card hides a discount on your first run with us. Every card wins something.</p>
            <div className="mt-5 grid grid-cols-3 gap-3 adc-row">{[0, 1, 2].map((i) => (
              <button key={i} type="button" onClick={() => pick(i)} disabled={flip !== null} aria-label={`Pick card ${i + 1}`} data-flip={flip === i ? 'true' : undefined} className="adc">
                <span className="adc__in"><span className="adc__face adc__front">?</span><span className="adc__face adc__back" aria-hidden="true"><i /></span></span>
              </button>))}</div>
          </>
        ) : (
          <form onSubmit={play} className="mt-3 space-y-3">
            <p className="text-sm text-black">Card {card + 1} it is. Where should we send your code?</p>
            <Trap value={form.website} onChange={(v) => setForm({ ...form, website: v })} />
            <div><label htmlFor="game-email" className="block text-sm font-semibold text-black">Email</label><input id="game-email" type="email" required autoComplete="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className={input} /></div>
            <div><label htmlFor="game-name" className="block text-sm font-semibold text-black">Name (optional)</label><input id="game-name" autoComplete="name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className={input} /></div>
            <div><label htmlFor="game-phone" className="block text-sm font-semibold text-black">Mobile (optional): we call to help plan your first run</label><input id="game-phone" type="tel" autoComplete="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className={input} /></div>
            <label className="flex items-start gap-3 text-sm text-mid"><input type="checkbox" checked={form.remind} onChange={(e) => setForm({ ...form, remind: e.target.checked })} className="mt-1 h-4 w-4 accent-[var(--brand)]" /><span>Remind me before my code ends.</span></label>
            <Consent id="game-consent" checked={form.consent} onChange={(v) => setForm({ ...form, consent: v })} />
            <Turnstile onToken={onToken} />
            <button type="submit" disabled={state.busy} className="inline-flex min-h-[48px] w-full items-center justify-center rounded-xl bg-brand-dark px-6 font-semibold text-white hover:bg-brand-deep disabled:opacity-60">{state.busy ? 'Turning your card' : 'Turn my card'}</button>
            {state.error && <p role="alert" className="text-sm font-semibold text-red-700">{state.error}</p>}
          </form>
        )}
      </div>
    </div>
  )
}
