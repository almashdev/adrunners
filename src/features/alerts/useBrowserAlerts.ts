'use client'

import { useCallback, useEffect, useState } from 'react'
import { browserAlerts, type AlertsAnswer, type AlertsCall } from '@/server/actions/alerts'
import { deviceLabel, nextStep, supportOf, type AlertsAs, type Support } from './model'

// This browser and alerts (0110): can it show them, are they on, turning them on or off. The worker (public/alerts-sw.js) is
// registered, and the permission asked, only when the person presses the button. What stays in the browser is one mark per
// portal: a short code for the person who turned alerts on here, so a page can say that they stopped.
export interface AlertsWho { as: AlertsAs; link?: string; publicKey: string }
export type AlertsStatus = 'loading' | 'on' | 'off' | 'stopped' | Exclude<Support, 'ready'>
const CHANGED = 'adr-alerts'
const WORKER = '/alerts-sw.js'
const RETRY = 'This browser could not turn alerts on. Try again, or use another browser.'

const mark = {
  get: (as: AlertsAs) => { try { return localStorage.getItem(`adr-alerts-${as}`) } catch { return null } },
  set: (as: AlertsAs, who: string | null) => { try { if (who) localStorage.setItem(`adr-alerts-${as}`, who); else localStorage.removeItem(`adr-alerts-${as}`) } catch { /* private mode */ } }
}
function keyBytes(b64: string): Uint8Array<ArrayBuffer> {
  const bin = atob(b64.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (b64.length % 4)) % 4))
  const out = new Uint8Array(new ArrayBuffer(bin.length))
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i)
  return out
}
function support(): Support {
  const n = navigator as Navigator & { standalone?: boolean }
  return supportOf({ ua: n.userAgent, maxTouchPoints: n.maxTouchPoints, standalone: window.matchMedia('(display-mode: standalone)').matches || n.standalone === true,
    hasPush: 'serviceWorker' in n && 'PushManager' in window, permission: 'Notification' in window ? Notification.permission : 'none' })
}
const current = async (): Promise<PushSubscription | null> => (await (await navigator.serviceWorker.getRegistration('/'))?.pushManager.getSubscription()) ?? null
/** A new subscription with the current key. The permission is already given: this never asks. */
async function subscribe(publicKey: string): Promise<PushSubscription> {
  await navigator.serviceWorker.register(WORKER, { scope: '/' })
  const reg = await navigator.serviceWorker.ready
  const old = await reg.pushManager.getSubscription()
  if (old) await old.unsubscribe()   // the push service or an older key ended it: start clean
  return reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(publicKey) })
}
const sameKey = (sub: PushSubscription, publicKey: string): boolean => {
  const have = sub.options.applicationServerKey ? new Uint8Array(sub.options.applicationServerKey) : null, want = keyBytes(publicKey)
  return !have || (have.length === want.length && have.every((v, i) => v === want[i]))
}
const turnOnCall = (sub: PushSubscription): AlertsCall => { const k = sub.toJSON().keys; return { do: 'on', endpoint: sub.endpoint, p256dh: k?.p256dh, auth: k?.auth, device: deviceLabel(navigator.userAgent) } }

/** The state of this browser for this person; with `quiet`, a browser where alerts were never turned on asks the server nothing. */
async function look(w: AlertsWho, quiet: boolean): Promise<AlertsStatus> {
  const s = support(), was = mark.get(w.as)
  if (s === 'ios_install' || s === 'unsupported') return s
  const none: AlertsStatus = s === 'blocked' ? 'blocked' : 'off'
  if (quiet && !was) return none
  const allowed = Notification.permission === 'granted'
  const found = allowed ? await current() : null, sub = found && sameKey(found, w.publicKey) ? found : null
  const r = await browserAlerts(w.as, w.link ?? null, { do: 'state', endpoint: sub?.endpoint })
  if (!r.ok) return none
  const step = nextStep({ mine: was === r.data.who, known: r.data.on, allowed })
  if (step === 'on') { mark.set(w.as, r.data.who); return 'on' }
  if (step !== 'again') return step === 'off' ? none : step
  const again = await browserAlerts(w.as, w.link ?? null, turnOnCall(await subscribe(w.publicKey))).catch(() => null)
  return again?.ok && again.data.on ? 'on' : 'stopped'
}
// the card and the notice on one page share one look, so an alert set up again is set up once
let looking: { key: string; quiet: boolean; answer: Promise<AlertsStatus> } | null = null
function lookOnce(w: AlertsWho, quiet: boolean): Promise<AlertsStatus> {
  const key = `${w.as}:${w.link ?? ''}`
  if (looking && looking.key === key && (quiet || !looking.quiet)) return looking.answer
  const before = looking?.answer.catch(() => undefined) ?? Promise.resolve()
  const mine = { key, quiet, answer: before.then(() => look(w, quiet)).finally(() => { if (looking === mine) looking = null }) }
  looking = mine
  return mine.answer
}

export function useBrowserAlerts(w: AlertsWho, quiet = false) {
  const { as, link, publicKey } = w
  const [status, setStatus] = useState<AlertsStatus>('loading')
  const [busy, setBusy] = useState(false)
  const [said, setSaid] = useState<{ ok: boolean; text: string } | null>(null)
  useEffect(() => {
    let live = true
    lookOnce({ as, link, publicKey }, quiet).then((s) => { if (live) setStatus(s) }, () => { if (live) setStatus('off') })
    const heard = (e: Event) => setStatus((e as CustomEvent<AlertsStatus>).detail)
    window.addEventListener(CHANGED, heard)
    return () => { live = false; window.removeEventListener(CHANGED, heard) }
  }, [as, link, publicKey, quiet])
  const tell = (s: AlertsStatus) => window.dispatchEvent(new CustomEvent(CHANGED, { detail: s }))

  const run = useCallback(async (f: () => Promise<{ ok: boolean; text: string } | null>) => {
    setBusy(true); setSaid(null)
    try { setSaid(await f()) } catch { setSaid({ ok: false, text: RETRY }) } finally { setBusy(false) }
  }, [])
  const refused = (r: AlertsAnswer) => ({ ok: false, text: r.ok ? RETRY : r.message })

  const turnOn = () => run(async () => {
    const p = await Notification.requestPermission()
    if (p === 'denied') { tell('blocked'); return null }
    if (p !== 'granted') return { ok: false, text: 'Your browser did not get a yes. Press the button again when you are ready.' }
    const now = await current()
    const sub = now && status !== 'stopped' && sameKey(now, publicKey) ? now : await subscribe(publicKey)
    const r = await browserAlerts(as, link ?? null, turnOnCall(sub))
    if (!r.ok || !r.data.on) return refused(r)
    mark.set(as, r.data.who); tell('on')
    return { ok: true, text: 'Alerts are on in this browser.' }
  })
  const turnOff = () => run(async () => {
    // the browser keeps its address: another person or portal may use it here
    const r = await browserAlerts(as, link ?? null, { do: 'off', endpoint: (await current())?.endpoint })
    if (!r.ok) return refused(r)
    mark.set(as, null); tell('off')
    return { ok: true, text: 'Alerts are off in this browser.' }
  })
  const test = () => run(async () => {
    const r = await browserAlerts(as, link ?? null, { do: 'test', endpoint: (await current())?.endpoint })
    return !r.ok ? refused(r) : r.data.n ? { ok: true, text: 'Test alert sent. It arrives within two minutes.' } : { ok: false, text: 'Alerts are not on in this browser any more. Reload the page and turn them on.' }
  })
  /** "No, thanks" on the notice: the person knows, so the mark goes. */
  const dismiss = () => { mark.set(as, null); tell(support() === 'blocked' ? 'blocked' : 'off') }
  return { status, busy, said, turnOn, turnOff, test, dismiss }
}
