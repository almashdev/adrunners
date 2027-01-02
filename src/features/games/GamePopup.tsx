'use client'

import { AppleRelayNote } from '@almash/kit/forms/relay-note';
import { X } from 'lucide-react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useCallback, useEffect, useRef, useState } from 'react'
import { MuteButton, buzz, confetti, play as sfx } from '@almash/kit/fx'
import dynamic from 'next/dynamic'
import { useSite } from '@/features/site/SiteContext'
import { Consent, resetBotCheck, Trap, Turnstile } from '@/features/site/forms'

// The discount game (REQ-092: a different game each visit, cycling through the kit's thirteen; REQ-091: a card at the bottom left). Pick one of three cards to reveal a discount on a first run. It shows once a visit, after the set
// seconds or when a visitor on a computer moves to leave, never on pages where someone is paying, signing in or filling
// the request form, and never again once played or closed (closing waits a week). The prize is drawn on the server.
const Stage = dynamic(() => import('./GameStage'), { ssr: false })
// the kit's games; the prize is drawn on the server when the code is claimed, so every game ends on "a discount"
const KINDS = ['wheel', 'doors', 'scratch', 'blackjack', 'cups', 'plinko', 'pack', 'coin', 'dice', 'slots', 'drop', 'mystery', 'jar'] as const
type Kind = (typeof KINDS)[number]
const LAST = 'adr_game_last'
/** The next game after the one this browser saw last: the games take turns, never the same one twice in a row. */
const nextKind = (): Kind => { try { const i = KINDS.indexOf((window.localStorage.getItem(LAST) ?? '') as Kind); const k = KINDS[(i + 1 + (crypto.getRandomValues(new Uint8Array(1))[0]! % 3)) % KINDS.length]!; window.localStorage.setItem(LAST, k); return k } catch { return 'wheel' } }
/** ?game=show&kind=wheel opens that game (the tests need a known one). */
const forcedKind = (): Kind | null => { const k = new URLSearchParams(window.location.search).get('kind'); return KINDS.find((x) => x === k) ?? null }
const WIN = { key: 'discount', short: 'WIN', label: 'a discount' }
const QUIET = /^\/(pay|invoice|gift-cards|my-request|account|sign-in|sign-up|reset-password|request|auth|unsubscribe)(\/|$)/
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
  const [kind, setKind] = useState<Kind>('wheel')
  const [reduced, setReduced] = useState(false)
  const [form, setForm] = useState({ email: '', name: '', phone: '', remind: true, consent: false, website: '', turnstile: '' })
  const [state, setState] = useState<{ busy: boolean; error?: string; won?: { code: string; prize: string; ends_at: string } }>({ busy: false })
  const box = useRef<HTMLDivElement>(null)
  const on = site.settings.game_on !== false
  const delay = Math.max(5, Number(site.settings.game_delay_seconds) || 25) * 1000
  const exit = site.settings.game_exit_intent !== false

  // each time the card opens, the next game takes its turn
  const openCard = useCallback(() => { setKind(forcedKind() ?? nextKind()); setReduced(window.matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.dataset.motion === 'paused'); setOpen(true) }, [])
  // never on top of someone who is typing: it waits and looks again
  const wait = useRef(0)
  const show = useCallback(function later() {
    if (seen()) return
    if (document.activeElement?.matches('input, textarea, select')) { window.clearTimeout(wait.current); wait.current = window.setTimeout(later, 15_000); return }
    markSeen(); openCard()
  }, [openCard])
  useEffect(() => {
    if (!on) return
    const forced = new URLSearchParams(window.location.search).get('game') === 'show'
    if (forced) { const t = window.setTimeout(openCard, 0); return () => window.clearTimeout(t) }
    if (QUIET.test(path) || navigator.webdriver || seen()) return
    const v = read()
    if (v === 'done' || v === 'off' || (v && Number(v) > Date.now())) return
    const t = window.setTimeout(show, delay)
    const leave = (e: MouseEvent) => { if (exit && e.clientY <= 0 && window.matchMedia('(pointer: fine)').matches) show() }
    document.addEventListener('mouseout', leave)
    return () => { window.clearTimeout(t); window.clearTimeout(wait.current); document.removeEventListener('mouseout', leave) }
  }, [on, path, delay, exit, show, openCard])
  // the card takes the focus once, when it opens: again on a later render would pull it out of the email field
  useEffect(() => { if (open) box.current?.focus({ preventScroll: true }) }, [open])
  useEffect(() => {
    if (!open) return
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') close() }
    document.addEventListener('keydown', esc)
    return () => document.removeEventListener('keydown', esc)
  })
  // the win: a sound, a short buzz and a burst of confetti (kit fx: muted with the sound switch, none with reduced motion)
  useEffect(() => { if (state.won) { sfx('win'); buzz(24); if (!reduced) confetti({ colors: ['#2b92d9', '#ffffff', '#0d0d0d', '#8fd0f7'], count: 90, y: 0.55 }) } }, [state.won, reduced])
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
    <div data-ak-card="" data-ak-kind="game" className="w-[min(28rem,calc(100vw-2rem))]">
      <div ref={box} tabIndex={-1} role="dialog" aria-modal="false" aria-labelledby="game-h" data-testid="game" className="max-h-[calc(100dvh-7rem)] w-full overflow-y-auto overscroll-contain rounded-3xl bg-white p-4 shadow-2xl shadow-black/30 outline-none sm:p-6">
        <div className="flex items-start justify-between gap-4">
          <h2 id="game-h" className="pt-1.5 font-display text-xl font-extrabold leading-tight text-black sm:text-2xl">{state.won ? 'You won' : card === null ? 'Play, win a discount' : 'You won a discount'}</h2>
          <span className="inline-flex items-center gap-1"><MuteButton />
          <button type="button" onClick={close} className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-mid hover:text-black" aria-label="Close the game"><X className="h-6 w-6" aria-hidden="true" /></button></span>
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
            <p className="mt-1 text-sm text-mid">For your first run with us. Every play wins something.</p>
            <div className="mt-3"><Stage kind={kind} prize={WIN} prizes={[WIN]} reduced={reduced} onReveal={() => setCard(0)} /></div>
          </>
        ) : (
          <form onSubmit={play} className="mt-3 space-y-3">
            <p className="text-sm text-black">You won a discount. Where should we send your code?</p>
            <Trap value={form.website} onChange={(v) => setForm({ ...form, website: v })} />
            <div><label htmlFor="game-email" className="block text-sm font-semibold text-black">Email</label><input id="game-email" type="email" required autoComplete="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className={input} /><AppleRelayNote inputId="game-email" className="text-xs text-gray-600" /></div>
            <div><label htmlFor="game-name" className="block text-sm font-semibold text-black">Name (optional)</label><input id="game-name" autoComplete="name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className={input} /></div>
            <div><label htmlFor="game-phone" className="block text-sm font-semibold text-black">Mobile (optional): we call to help plan your first run</label><input id="game-phone" type="tel" autoComplete="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className={input} /></div>
            <label className="flex items-start gap-3 text-sm text-mid"><input type="checkbox" checked={form.remind} onChange={(e) => setForm({ ...form, remind: e.target.checked })} className="mt-1 h-4 w-4 accent-[var(--brand)]" /><span>Remind me before my code ends.</span></label>
            <Consent id="game-consent" checked={form.consent} onChange={(v) => setForm({ ...form, consent: v })} />
            <Turnstile onToken={onToken} />
            <button type="submit" disabled={state.busy} className="inline-flex min-h-[48px] w-full items-center justify-center rounded-xl bg-brand-dark px-6 font-semibold text-white hover:bg-brand-deep disabled:opacity-60">{state.busy ? 'Sending your code' : 'Send my code'}</button>
            {state.error && <p role="alert" className="text-sm font-semibold text-red-700">{state.error}</p>}
          </form>
        )}
      </div>
    </div>
  )
}
