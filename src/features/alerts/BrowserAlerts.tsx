'use client'

import { usePathname } from 'next/navigation'
import { BellOff } from 'lucide-react'
import { useBrowserAlerts, type AlertsWho } from './useBrowserAlerts'

const main = 'inline-flex min-h-[44px] items-center justify-center rounded-xl bg-brand-dark px-5 text-sm font-semibold text-white transition-colors hover:bg-brand-deep disabled:opacity-60'
const quiet = 'inline-flex min-h-[44px] items-center justify-center rounded-xl border border-border bg-white px-5 text-sm font-semibold text-black transition-colors hover:border-mid disabled:opacity-60'
const WHAT: Record<AlertsWho['as'], string> = {
  staff: 'Get an alert on this computer or phone when a lead, a payment or a task needs you, even with AdRunners closed. Daily digests stay in the list.',
  advertiser: 'Get an alert on this computer or phone when a quote, a proof or a delivery update is ready, even with AdRunners closed.',
  distributor: 'Get an alert on this phone when a route is offered to you or changes.'
}
const BLOCKED = 'Alerts are blocked for this site. Allow notifications for AdRunners in your browser settings, then reload this page.'

/** The alerts card (0109). The permission is asked only when the button is pressed. */
export function BrowserAlerts(w: AlertsWho) {
  const a = useBrowserAlerts(w), on = a.status === 'on'
  return (
    <section id="alerts" aria-labelledby="alerts-title" className="mt-6 min-w-0 rounded-2xl border border-border bg-white p-4 sm:p-6" data-testid="browser-alerts" data-status={a.status}>
      <h2 id="alerts-title" className="font-display text-lg font-bold text-black"><span>Alerts in this browser</span>{on && <span className="ml-2 inline-block rounded-full bg-emerald-100 px-2.5 py-0.5 align-middle text-xs font-semibold text-emerald-900">On</span>}</h2>
      <p className="mt-1 max-w-2xl text-sm text-mid">{WHAT[w.as]}</p>
      {a.status === 'loading' && <p className="mt-3 text-sm text-mid">Checking this browser.</p>}
      {a.status === 'ios_install' && (w.as === 'distributor'
        ? <p className="mt-3 text-sm text-black">On an iPhone or iPad, route alerts come through the AdRunners app.</p>
        : <ol className="mt-3 list-decimal space-y-1 pl-5 text-sm text-black">
          <li>On an iPhone or iPad, open AdRunners in Safari and tap <b>Share</b>.</li>
          <li>Tap <b>Add to Home Screen</b>, then <b>Add</b>.</li>
          <li>Open AdRunners from your Home Screen, sign in and turn alerts on here.</li>
        </ol>)}
      {a.status === 'unsupported' && <p className="mt-3 text-sm text-black">This browser cannot show alerts. Use Chrome, Edge, Firefox or Safari.</p>}
      {a.status === 'blocked' && <p className="mt-3 text-sm text-black">{BLOCKED}</p>}
      {a.status === 'stopped' && <p className="mt-3 text-sm font-semibold text-black">Alerts stopped in this browser. Turn them on again.</p>}
      {(a.status === 'off' || a.status === 'stopped') && (
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <button type="button" className={main} disabled={a.busy} onClick={a.turnOn}>{a.busy ? 'One moment' : 'Turn on alerts'}</button>
          <span className="text-sm text-mid">Your browser asks you once. You can turn alerts off at any time.</span>
        </div>)}
      {on && (
        <div className="mt-4 flex flex-wrap gap-3">
          <button type="button" className={quiet} disabled={a.busy} onClick={a.test}>Send a test alert</button>
          <button type="button" className={quiet} disabled={a.busy} onClick={a.turnOff}>Turn off in this browser</button>
        </div>)}
      {a.said && <p role={a.said.ok ? 'status' : 'alert'} className={`mt-3 text-sm ${a.said.ok ? 'text-mid' : 'font-semibold text-red-700'}`}>{a.said.text}</p>}
    </section>
  )
}

/** "Alerts stopped": shown where alerts were on and the browser ended them (a reset permission, cleared data). Nobody who
 *  never turned alerts on, or who turned them off, sees it. On the page with the card, the card says it. */
export function AlertsStopped(w: AlertsWho) {
  const a = useBrowserAlerts(w, true), path = usePathname()
  if (a.status !== 'stopped' || path.endsWith('/notifications')) return null
  return (
    <div role="status" className="mb-4 flex flex-wrap items-center gap-3 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-black" data-testid="alerts-stopped">
      <BellOff aria-hidden="true" className="size-5 shrink-0" />
      <p className="min-w-0 flex-1 basis-56"><b className="block">Alerts stopped in this browser</b>{a.said && !a.said.ok ? a.said.text : 'Your browser turned them off. Turn them on again to hear when something needs you.'}</p>
      <button type="button" className={main} disabled={a.busy} onClick={a.turnOn}>{a.busy ? 'One moment' : 'Turn on alerts'}</button>
      <button type="button" className={quiet} disabled={a.busy} onClick={a.dismiss}>Leave them off</button>
    </div>
  )
}
