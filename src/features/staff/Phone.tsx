'use client'
import { phoneHidden } from './phone-hidden'
import { CallButton } from './CallButton'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { Act } from './Act'
import { sbtn2, sinput } from './styles'

// The shared phone line in the staff portal: the caller pop-up and the text box. Calls and texts run through the
// Almash hub; this app shows what the hub forwards and never holds a phone key. The greeting is the staff member's
// own name and no business name, because one line serves several businesses.

export interface Person { known: boolean; name: string | null; business_name: string | null; items: Array<{ kind: string; id: string; label: string; status: string; open: boolean; url: string }> }
interface Call { say: string; id: string; thread_id: string; number: string; at: string; answered_at: string | null; ended_at: string | null; missed: boolean; live: boolean; person: Person
  past: { calls: number; texts: number }; notes: Array<{ id: string; body: string; at: string; by: string }> }
interface Calls { poll_ms: number; me: string | null; line: string; calls: Call[]; scripts: Array<{ code: string; title: string; steps: string[] }> }

const stateOf = (c: Call) => (c.live ? (c.answered_at ? 'On the phone now' : 'Ringing now') : c.missed ? 'Missed call' : 'Call ended')

/** Polls for calls ringing now or just ended and shows one card per call, newest first. */
export function CallerPopup({ canWrite }: { canWrite: boolean }) {
  const [data, setData] = useState<Calls | null>(null)
  const [gone, setGone] = useState<Record<string, true>>({})
  const [small, setSmall] = useState<Record<string, true>>({})
  const [tab, setTab] = useState<Record<string, string>>({})
  useEffect(() => {
    let stop = false
    let pace = 10_000
    let timer: ReturnType<typeof setTimeout>
    const tick = async () => {
      if (stop) return
      if (document.visibilityState === 'visible') {
        try { const r = await fetch('/api/staff/calls', { cache: 'no-store' }); if (r.ok) { const d = ((await r.json()) as { data: Calls }).data; pace = d.poll_ms || pace; setData(d) } } catch { /* the next tick tries again */ }
      }
      timer = setTimeout(tick, pace)
    }
    timer = setTimeout(tick, 1200)
    return () => { stop = true; clearTimeout(timer) }
  }, [])
  const shown = (data?.calls ?? []).filter((c) => !gone[c.id])
  if (!data || shown.length === 0) return null
  return (
    <div className="fixed inset-x-2 bottom-2 z-50 flex flex-col gap-2 sm:inset-x-auto sm:right-4 sm:w-[380px]" aria-live="polite" data-testid="caller-popup">
      {shown.map((c) => {
        const name = c.person.name ?? 'Unknown caller'
        const script = data.scripts.find((s) => s.code === tab[c.id])
        if (small[c.id]) return (<button key={c.id} type="button" onClick={() => setSmall(({ [c.id]: _x, ...rest }) => rest)} className="min-h-[44px] rounded-xl border border-border bg-black px-4 text-left text-sm font-semibold text-white shadow-lg">{stateOf(c)}: {name}</button>)
        return (
          <section key={c.id} aria-label={`Call from ${name}`} className="max-h-[80vh] overflow-y-auto rounded-xl border border-border bg-white p-4 shadow-xl">
            <div className="flex items-start justify-between gap-3">
              <div><p className="text-xs font-semibold uppercase tracking-wide text-brand-dark">{stateOf(c)}</p><h2 className="font-display text-lg font-bold text-black">{name}</h2>
                <p className="text-sm text-mid">{c.person.business_name ? `${c.person.business_name}, ` : ''}{c.number}</p></div>
              <div className="flex gap-1">
                <button type="button" onClick={() => setSmall((s) => ({ ...s, [c.id]: true }))} className="min-h-[36px] shrink-0 whitespace-nowrap rounded-lg border border-border px-2 text-xs font-semibold [overflow-wrap:normal]">Smaller</button>
                <button type="button" onClick={() => setGone((g) => ({ ...g, [c.id]: true }))} className="min-h-[36px] shrink-0 whitespace-nowrap rounded-lg border border-border px-2 text-xs font-semibold [overflow-wrap:normal]">Close</button>
              </div>
            </div>
            <p className="mt-3 rounded-lg bg-cream p-3 text-sm text-black"><span className="font-semibold">Say: </span>{c.say}</p>
            {!c.person.known && <p className="mt-2 text-sm text-mid">New caller: no AdRunners record has this number yet.</p>}
            {c.person.items.length > 0 && (
              <ul className="mt-3 space-y-1 text-sm">{c.person.items.slice(0, 5).map((i) => <li key={i.id}><Link href={i.url} className="font-medium text-brand-dark underline underline-offset-2">{i.label}</Link> <span className="text-mid">({i.status.replace('_', ' ')})</span></li>)}</ul>)}
            <p className="mt-2 text-xs text-mid">{c.past.calls} earlier calls, {c.past.texts} texts. <Link href={`/staff/phone?thread=${c.thread_id}`} className="underline">Open the thread</Link></p>
            {data.scripts.length > 0 && (
              <div className="mt-3">
                <div role="group" aria-label="Call scripts" className="flex flex-wrap gap-1">{data.scripts.map((s) => <button key={s.code} type="button" aria-pressed={tab[c.id] === s.code} onClick={() => setTab((t) => ({ ...t, [c.id]: t[c.id] === s.code ? '' : s.code }))} className={`min-h-[36px] rounded-lg border px-2 text-xs font-semibold ${tab[c.id] === s.code ? 'border-brand bg-brand-light text-brand-dark' : 'border-border text-black'}`}>{s.title}</button>)}</div>
                {script && <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm text-black">{script.steps.map((st, i) => <li key={i}>{st}</li>)}</ol>}
              </div>)}
            {c.notes.length > 0 && <ul className="mt-3 space-y-1 border-t border-border pt-2 text-xs text-mid">{c.notes.map((n) => <li key={n.id}>{n.by}: {n.body}</li>)}</ul>}
            {canWrite && (
              <Act action="phone_note" hidden={{ thread: c.thread_id, call: c.id }} label="Save note" quiet className="mt-3 space-y-2">
                <label className="sr-only" htmlFor={`note-${c.id}`}>Note about this call</label>
                <textarea id={`note-${c.id}`} name="body" rows={2} maxLength={4000} className={`${sinput} py-2`} placeholder="What the call was about" />
              </Act>)}
          </section>)
      })}
    </div>
  )
}

/** Call and Text beside a phone number. Call places the call in the Almash hub's browser phone on the shared line (r44
 *  port), never from the staff member's own phone; Text opens the thread for that number in Texts and calls. */
export function TextButton({ phone, canSend, call }: { phone: string; canSend: boolean; call?: { kind: 'lead' | 'booking'; id: string } }) {
  return (
    <span className="inline-flex flex-wrap gap-2">
      {call && <CallButton kind={call.kind} id={call.id} className={sbtn2} />}
      {canSend && !phoneHidden(phone) && <Link href={`/staff/phone?to=${encodeURIComponent(phone)}`} className={sbtn2}>Text</Link>}
    </span>
  )
}
