'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { AlertTriangle, Camera, Check, ChevronDown, CloudOff, FileText, Flag, Images, Loader2, MapPin, Play, Trash2 } from 'lucide-react'
import { dayClock } from '@/lib/clock'
import { GoodToGo } from '@almash/kit/ready'
import '@almash/kit/ready/ready.css'
import { nextCard } from '@almash/kit/steps'
import { StepsCard } from '@almash/kit/steps/StepsCard'
import '@almash/kit/steps/steps.css'
import { dueWords, FORECAST, forecastWords, groups, moneyTiles, MY_WORD, myNext, payLine, photosNeeded, PICK_MOST, pickedWords, PORTAL, PROBLEM, routeLine, routeOfPhoto, routeReady, RULES, RULES_DONE, type MyRoute, type MyRoutes } from './model'
import { photoFacts } from './photo-facts'
import { drop, place, put, shrink, waiting, type Waiting } from './queue'

// The distributor's page, made for one hand on a phone outside: one route open at a time, big buttons, photos that wait on
// the phone and send themselves. Every rule (how many photos, whose route it is) is the database's; this page only asks.
const big = 'flex min-h-14 w-full items-center justify-center gap-2 rounded-xl px-5 text-base font-bold transition-transform active:scale-[0.98] motion-reduce:transition-none disabled:opacity-60'
const main = `${big} bg-brand-dark text-white`
const quiet = `${big} border border-border bg-white text-black`
const field = 'mt-1 min-h-12 w-full rounded-lg border border-border bg-white px-3 text-base text-black focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/25'
const NO_NET = 'No signal. Try again when you have a bar or two.'
type Said = { bad: boolean; text: string } | null

export function RoutePortal({ token, first }: { token: string; first: MyRoutes }) {
  const [d, setD] = useState(first)
  const [queue, setQueue] = useState<Waiting[]>([])
  const [offline, setOffline] = useState(false)
  const [sent, setSent] = useState(0) // of the ones now on their way
  const asked = useSearchParams()?.get('on') // the route a phone alert is about
  const [openId, setOpenId] = useState<string | null>(first.routes.find((r) => r.id === asked)?.id ?? first.routes.find((r) => r.status === 'started' || r.status === 'sent_back')?.id ?? (first.routes.length === 1 ? first.routes[0]!.id : null))
  const sending = useRef(false)
  const ids = d.routes.map((r) => r.id).join(',')

  const step = useCallback(async (body: Record<string, unknown>): Promise<Said> => {
    try {
      const r = await fetch(`/my-routes/${token}/do`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
      const j = (await r.json().catch(() => null)) as { ok?: boolean; page?: MyRoutes | null; message?: string } | null
      setOffline(false)
      if (j?.ok) { if (j.page) setD(j.page); return null }
      return { bad: true, text: j?.message ?? 'That did not save. Try again.' }
    } catch { setOffline(true); return { bad: true, text: NO_NET } }
  }, [token])

  /** Sends what waits, one at a time. No signal or a busy server leaves the rest for the next try; a refusal is shown on the item. */
  const flush = useCallback(async () => {
    if (sending.current) return
    sending.current = true
    try {
      // read again after each one: a photo taken while this runs goes in the same pass
      for (let w: Waiting | undefined; (w = (await waiting(ids.split(','))).find((x) => !x.error));) {
        const item = w
        let r: Response
        try {
          if (item.kind === 'photo') {
            const f = new FormData()
            for (const [k, v] of Object.entries(item.fields)) f.set(k, v)
            f.set('file', new File([item.blob!], 'photo.jpg', { type: 'image/jpeg' }))
            r = await fetch(`/my-routes/${token}/photo?route=${item.route}&id=${item.id}`, { method: 'POST', body: f })
          } else r = await fetch(`/my-routes/${token}/do`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ what: 'problem', id: item.route, item: item.id, ...item.fields }) })
        } catch { setOffline(true); break }
        setOffline(false)
        if (r.ok) {
          await drop(item.id)
          setSent((n) => n + 1)
          if (item.kind === 'photo') setD((x) => ({ ...x, routes: x.routes.map((q) => (q.id === item.route && !q.photos.some((p) => p.id === item.id) ? { ...q, photos: [...q.photos, { id: item.id, taken_at: item.fields.taken_at ?? new Date().toISOString(), place: !!item.fields.lat }] } : q)) }))
          else { const j = (await r.json().catch(() => null)) as { page?: MyRoutes | null } | null; if (j?.page) setD(j.page) }
        } else if (r.status === 429 || r.status >= 500) break
        else { const j = (await r.json().catch(() => null)) as { message?: string } | null; await put({ ...item, error: j?.message ?? 'This did not send.' }) }
        setQueue(await waiting(ids.split(',')))
      }
    } finally { sending.current = false; const left = await waiting(ids.split(',')); setQueue(left); if (!left.some((x) => !x.error)) setSent(0) }
  }, [ids, token])

  useEffect(() => {
    const go = () => { void flush() }
    go()
    const t = setInterval(go, 15_000)
    window.addEventListener('online', go)
    document.addEventListener('visibilitychange', go)
    return () => { clearInterval(t); window.removeEventListener('online', go); document.removeEventListener('visibilitychange', go) }
  }, [flush])

  const add = useCallback(async (w: Waiting) => { await put(w); setQueue(await waiting(ids.split(','))); void flush() }, [flush, ids])
  const waits = queue.filter((w) => !w.error).length
  const tiles = moneyTiles(d.money), steps = d.steps && nextCard(d.steps) ? d.steps : null, next = steps ? null : myNext(d), coming = forecastWords(d.forecast)
  const openRoute = (id: string) => { setOpenId(id); requestAnimationFrame(() => document.querySelector(`[data-row="${id}"]`)?.scrollIntoView({ block: 'start', behavior: 'smooth' })) }
  return (
    <div className="space-y-6">
      {tiles.length > 0 && (
        <dl className="today-tiles today-tiles--three" data-testid="my-money">{tiles.map((t) => (
          <div key={t.label} className="today-tile"><dt className="today-tile__label">{t.label}</dt><dd className="today-tile__value">{t.value}</dd></div>))}</dl>)}
      {(waits > 0 || offline) && (
        <div role="status" data-testid="sync" className="sticky top-2 z-10 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-950 shadow-sm"><div className="flex items-center gap-2">
          {offline ? <CloudOff aria-hidden="true" className="size-5 shrink-0" /> : <Loader2 aria-hidden="true" className="size-5 shrink-0 animate-spin motion-reduce:animate-none" />}
          <span className="grow">{waits > 0 ? `${waits} waiting to send. ${offline ? 'They go by themselves when you have signal.' : 'Keep this page open.'}` : 'No signal right now.'}</span>
          {offline && waits > 0 && <button type="button" className="min-h-11 shrink-0 px-2 underline underline-offset-2" onClick={() => { void flush() }}>Try now</button>}</div>
          {waits + sent > 1 && <div role="progressbar" aria-label="Photos sent" aria-valuemin={0} aria-valuemax={sent + waits} aria-valuenow={sent} aria-valuetext={`${sent} of ${sent + waits} sent`} className="mt-2 h-2 overflow-hidden rounded-full bg-amber-200"><div className="h-full origin-left rounded-full bg-amber-700 transition-transform motion-reduce:transition-none" style={{ transform: `scaleX(${sent / (sent + waits)})` }} /></div>}
        </div>)}
      {steps && <StepsCard t={steps} viewer="owner" brand="AdRunners" />}
      {steps && d.terms_to_sign && <a href={`/my-routes/${token}/terms`} className={quiet}><FileText aria-hidden="true" className="size-5" />Read and sign the program terms</a>}
      {next && (
        <section aria-labelledby="my-next" data-testid="my-next" className="rounded-2xl border border-brand-dark bg-white p-4">
          <p className="text-sm font-semibold text-brand-dark">Your next step</p>
          <h2 id="my-next" className="font-display text-xl font-bold text-black">{next.title}</h2>
          <p className="mb-3 mt-1 text-base text-mid">{next.why}</p>
          {next.route ? <button type="button" className={main} onClick={() => openRoute(next.route!)}>{next.button}</button>
            : <a className={main} href={next.to === 'terms' ? `/my-routes/${token}/terms` : `/my-statement/${token}#documents`}>{next.button}</a>}
        </section>)}
      {d.routes.length === 0 && <p className="rounded-2xl border border-dashed border-border bg-white p-6 text-mid">{PORTAL.none}</p>}
      {groups(d).map((g) => (
        <section key={g.key} aria-labelledby={`g-${g.key}`}>
          <h2 id={`g-${g.key}`} className="mb-2 font-display text-lg font-bold text-black">{g.title}</h2>
          <ul className="space-y-3">{g.routes.map((r) => (
            <RouteCard key={r.id} r={r} d={d} token={token} open={openId === r.id} onOpen={() => setOpenId(openId === r.id ? null : r.id)} step={step} add={add}
              waits={queue.filter((w) => w.route === r.id)} onDrop={async (id) => { await drop(id); setQueue(await waiting(ids.split(','))) }} />))}</ul>
        </section>))}
      {coming && (
        <section aria-labelledby="my-coming" data-testid="my-coming" className="rounded-2xl border border-border bg-white p-4">
          <h2 id="my-coming" className="font-display text-lg font-bold text-black">{FORECAST.title}</h2>
          <ul className="mt-2 divide-y divide-border">{coming.rows.map((r) => <li key={r.id} className="flex items-start justify-between gap-4 py-2"><span><span className="block font-semibold text-black">{r.name}</span><span className="block text-sm text-mid">{r.line}</span></span><span className="shrink-0 font-semibold text-black">{r.pay}</span></li>)}</ul>
          <p className="mt-2 font-semibold text-black">{coming.totals.join(' ')}</p>
          <p className="mt-1 text-sm text-mid">{FORECAST.note}</p>
        </section>)}
    </div>
  )
}

interface CardProps { r: MyRoute; d: MyRoutes; token: string; open: boolean; onOpen: () => void; step: (b: Record<string, unknown>) => Promise<Said>; add: (w: Waiting) => Promise<void>; waits: Waiting[]; onDrop: (id: string) => Promise<void> }
function RouteCard({ r, d, token, open, onOpen, step, add, waits, onDrop }: CardProps) {
  const [busy, setBusy] = useState<string | null>(null)
  const [said, setSaid] = useState<Said>(null)
  const [panel, setPanel] = useState<'decline' | 'problem' | 'finish' | null>(null)
  const act = async (name: string, make: () => Promise<Record<string, unknown>> | Record<string, unknown>) => {
    setBusy(name); setSaid(null)
    const s = await step({ what: name, id: r.id, ...(await make()) })
    setBusy(null); setSaid(s)
    if (!s) setPanel(null)
  }
  const live = r.status === 'started' || r.status === 'sent_back'
  return (
    <li className="scroll-mt-4 rounded-2xl border border-border bg-white" data-row={r.id} data-testid="route" data-status={r.status}>
      <button type="button" onClick={onOpen} aria-expanded={open} className="flex min-h-14 w-full items-center justify-between gap-3 p-4 text-left">
        <span><span className="block font-display text-lg font-bold text-black">{r.name}</span>
          <span className="block text-sm text-mid">{routeLine(r)} {dueWords(r.due_from, r.due_to)}</span>
          <span className="mt-1 inline-block rounded-full bg-brand-light px-2.5 py-0.5 text-xs font-semibold text-brand-deep">{MY_WORD[r.status] ?? r.status}</span></span>
        <ChevronDown aria-hidden="true" className={`size-6 shrink-0 text-mid transition-transform motion-reduce:transition-none ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div className="space-y-4 border-t border-border p-4">
          {r.back_reason && <p role="note" className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm font-semibold text-amber-950">Please fix: {r.back_reason}</p>}
          {r.instructions && <p className="whitespace-pre-wrap text-base text-black">{r.instructions}</p>}
          {r.streets && <details open={!live} className="rounded-xl bg-cream p-3"><summary className="min-h-8 cursor-pointer font-semibold text-black">Streets</summary><p className="mt-1 whitespace-pre-wrap text-base text-black">{r.streets}</p></details>}
          {r.map && <a href={`/my-routes/${token}/file/map/${r.id}`} target="_blank" rel="noopener" className={quiet}><MapPin aria-hidden="true" className="size-5" />Open the map</a>}
          {['offered', 'accepted'].includes(r.status) && <>
            <p className="text-sm text-mid">{payLine(r.doors_planned, d.rate_per_1000_cents)}</p>
            <Rules />
            {r.status === 'offered' && <button type="button" className={main} disabled={!!busy} title={busy ? 'One moment: this is still working.' : undefined} onClick={() => act('accept', () => ({}))}><Check aria-hidden="true" className="size-5" />{busy === 'accept' ? 'Saving' : 'Accept this route'}</button>}
            {r.status === 'accepted' && <GoodToGo lines={routeReady(r, d.today)} what="this route" heading="h3" />}
            {r.status === 'accepted' && r.due_from <= d.today && <button type="button" className={main} disabled={!!busy} title={busy ? 'One moment: this is still working.' : undefined} onClick={() => act('start', place)}><Play aria-hidden="true" className="size-5" />{busy === 'start' ? 'Starting' : 'Start the route'}</button>}
            {r.status === 'accepted' && r.due_from <= d.today && <p className="text-sm text-mid">Your phone asks to use your location. Our office sees where each photo was taken. The advertiser only sees rounded dots, never your name.</p>}
            {panel === 'decline'
              ? <Ask label="Why not?" send={busy === 'decline' ? 'Saving' : 'Give the route back'} busy={!!busy} onCancel={() => setPanel(null)} onSend={(v) => act('decline', () => ({ reason: v }))} />
              : <button type="button" className={quiet} onClick={() => setPanel('decline')}>I cannot do it</button>}
          </>}
          {live && <Work r={r} d={d} token={token} waits={waits} add={add} onDrop={onDrop} act={act} busy={busy} panel={panel} setPanel={setPanel} />}
          {(r.status === 'finished' || r.status === 'approved') && <p className="text-base text-black">{(r.doors_done ?? 0).toLocaleString('en-CA')} doors, {r.photos.length} photos. {r.status === 'finished' ? 'Our office checks it, then it goes on your pay statement.' : 'It is on your pay statement.'}</p>}
          {said && <p role="alert" className="font-semibold text-red-700">{said.text}</p>}
        </div>)}
    </li>
  )
}

const Rules = () => <details className="rounded-xl bg-cream p-3"><summary className="min-h-8 cursor-pointer font-semibold text-black">The rules at every door</summary><ul className="mt-2 list-disc space-y-1.5 pl-5 text-base text-black">{RULES.map((x) => <li key={x}>{x}</li>)}</ul></details>

function Ask({ label, send, busy, onSend, onCancel }: { label: string; send: string; busy: boolean; onSend: (v: string) => void; onCancel: () => void }) {
  const [v, setV] = useState('')
  return (
    <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); onSend(v) }}>
      <label className="block font-semibold text-black">{label}<textarea value={v} onChange={(e) => setV(e.target.value)} required minLength={3} maxLength={500} rows={2} className={`${field} py-2`} /></label>
      <button type="submit" className={main} disabled={busy} title={busy ? 'One moment: this is still working.' : undefined}>{send}</button>
      <button type="button" className={quiet} onClick={onCancel}>Back</button>
    </form>
  )
}

function Work({ r, d, token, waits, add, onDrop, act, busy, panel, setPanel }: Omit<CardProps, 'open' | 'onOpen' | 'step'> & { act: (name: string, make: () => Promise<Record<string, unknown>> | Record<string, unknown>) => Promise<void>; busy: string | null; panel: string | null; setPanel: (p: 'problem' | 'finish' | null) => void }) {
  const cam = useRef<HTMLInputElement>(null), gallery = useRef<HTMLInputElement>(null)
  const [note, setNote] = useState<string | null>(null)
  const [making, setMaking] = useState(0)
  const [doors, setDoors] = useState(String(r.doors_done ?? ''))
  const [rules, setRules] = useState(false)
  const [kind, setKind] = useState('no_flyers')
  const [text, setText] = useState('')
  const pics = waits.filter((w) => w.kind === 'photo')
  const have = r.photos.length, need = photosNeeded(Number(doors) || r.doors_planned, d), open = waits.filter((w) => !w.error).length
  async function shot(files: FileList | null) {
    setNote(null)
    for (const f of [...(files ?? [])].slice(0, 10)) {
      setMaking((n) => n + 1)
      try {
        const at = new Date().toISOString(), [pic, where] = await Promise.all([shrink(f), place()])
        await add({ id: crypto.randomUUID(), route: r.id, at: Date.now(), kind: 'photo', blob: pic.blob, thumb: pic.thumb, fields: { taken_at: at, ...where } })
      } catch { setNote('That photo could not be read. Take it again.') } finally { setMaking((n) => n - 1) }
    }
    if (cam.current) cam.current.value = ''
  }
  /** Photos from the gallery: each keeps the time and place its own file holds, and goes to the route that was open then. The phone's place now is never used. */
  async function picked(files: FileList | null) {
    const all = [...(files ?? [])], n = { here: 0, other: 0, early: 0, bad: 0, over: Math.max(0, all.length - PICK_MOST) }
    setNote(null); setMaking((x) => x + 1)
    for (const f of all.slice(0, PICK_MOST)) {
      try {
        const facts = photoFacts(await f.slice(0, 262_144).arrayBuffer()), route = routeOfPhoto(facts.taken_at, r.id, d.routes)
        if (!route) { n.early += 1; continue }
        const pic = await shrink(f)
        await add({ id: crypto.randomUUID(), route, at: Date.now(), kind: 'photo', blob: pic.blob, thumb: pic.thumb, fields: { picked: 'true', ...facts } })
        n[route === r.id ? 'here' : 'other'] += 1
      } catch { n.bad += 1 }
    }
    setMaking((x) => x - 1); setNote(pickedWords(n))
    if (gallery.current) gallery.current.value = ''
  }
  async function problem() {
    await add({ id: crypto.randomUUID(), route: r.id, at: Date.now(), kind: 'problem', fields: { kind, note: text, ...(await place()) } })
    setText(''); setPanel(null); setNote('Noted.')
  }
  return (
    <div className="space-y-4">
      <div>
        <p className="flex justify-between text-base font-semibold text-black"><span>{have} {have === 1 ? 'photo' : 'photos'}, {photosNeeded(r.doors_planned, d)} needed</span><span className="text-mid">{pics.length ? `${pics.length} waiting` : ''}</span></p>
        <div aria-hidden="true" className="mt-1 h-2 overflow-hidden rounded-full bg-cream"><div className="h-full origin-left rounded-full bg-brand-dark transition-transform motion-reduce:transition-none" style={{ transform: `scaleX(${Math.min(1, have / photosNeeded(r.doors_planned, d))})` }} /></div>
      </div>
      <input ref={cam} type="file" accept="image/*" capture="environment" className="sr-only" tabIndex={-1} aria-label="Take a photo" data-testid="camera" onChange={(e) => { void shot(e.target.files) }} />
      <button type="button" className={`${main} min-h-20 text-lg`} onClick={() => cam.current?.click()}><Camera aria-hidden="true" className="size-7" />{making > 0 ? 'Saving the photo' : 'Take a photo'}</button>
      <input ref={gallery} type="file" accept="image/*" multiple className="sr-only" tabIndex={-1} aria-label="Choose photos" data-testid="gallery" onChange={(e) => { void picked(e.target.files) }} />
      <button type="button" className={quiet} onClick={() => gallery.current?.click()}><Images aria-hidden="true" className="size-5" />Choose photos, up to {PICK_MOST}</button>
      {note && <p role="status" className="text-sm font-semibold text-black">{note}</p>}
      {(have > 0 || pics.length > 0) && (
        <ul className="grid grid-cols-4 gap-2" data-testid="photos">
          {pics.map((w) => (
            <li key={w.id} className="relative aspect-square overflow-hidden rounded-lg border border-amber-300">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={w.thumb} alt="Photo waiting to send" className="size-full object-cover opacity-60" />
              {w.error && <button type="button" onClick={() => { void onDrop(w.id) }} className="absolute inset-0 flex items-center justify-center bg-white/85 p-1 text-center text-xs font-semibold text-red-700">{w.error} Tap to remove.</button>}
            </li>))}
          {r.photos.slice(-11).reverse().map((p) => (
            <li key={p.id} className="relative aspect-square overflow-hidden rounded-lg border border-border">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`/my-routes/${token}/file/photo/${p.id}?s=1`} alt={`Photo taken ${dayClock(p.taken_at)}`} loading="lazy" className="size-full object-cover" />
              <button type="button" aria-label={`Remove the photo taken ${dayClock(p.taken_at)}`} disabled={!!busy} title={busy ? 'One moment: this is still working.' : undefined} onClick={() => { if (window.confirm('Remove this photo?')) void act('photo_remove', () => ({ item: p.id })) }}
                className="absolute bottom-0 right-0 flex size-11 items-end justify-end p-1.5"><span className="rounded-md bg-white/90 p-1 text-black"><Trash2 aria-hidden="true" className="size-4" /></span></button>
            </li>))}
        </ul>)}
      {waits.filter((w) => w.kind === 'problem' && w.error).map((w) => <p key={w.id} role="alert" className="flex items-center justify-between gap-3 text-sm font-semibold text-red-700">Your note did not send: {w.error}<button type="button" className="min-h-11 shrink-0 px-2 underline underline-offset-2" onClick={() => { void onDrop(w.id) }}>Remove</button></p>)}
      {r.problems.length > 0 && <ul className="space-y-1 text-sm text-black">{r.problems.map((p) => <li key={p.id} className="flex gap-2"><AlertTriangle aria-hidden="true" className="size-4 shrink-0 text-amber-700" />{PROBLEM[p.kind] ?? p.kind}{p.note ? `: ${p.note}` : ''}</li>)}</ul>}
      {panel === 'problem' ? (
        <form className="space-y-3 rounded-xl bg-cream p-3" onSubmit={(e) => { e.preventDefault(); void problem() }}>
          <fieldset className="space-y-2"><legend className="font-semibold text-black">What is the problem?</legend>
            {Object.entries(PROBLEM).map(([k, w]) => <label key={k} className="flex min-h-11 items-center gap-3 rounded-lg border border-border bg-white px-3 text-base text-black"><input type="radio" name={`kind-${r.id}`} value={k} checked={kind === k} onChange={() => setKind(k)} className="size-5 accent-brand-dark" />{w}</label>)}</fieldset>
          <label className="block font-semibold text-black">Where, or anything to add<input value={text} onChange={(e) => setText(e.target.value)} maxLength={500} className={field} /></label>
          <button type="submit" className={main}>Save the note</button><button type="button" className={quiet} onClick={() => setPanel(null)}>Back</button>
        </form>
      ) : panel === 'finish' ? (
        <form className="space-y-3 rounded-xl bg-cream p-3" data-testid="finish" onSubmit={(e) => { e.preventDefault(); void act('finish', () => ({ doors, rules, note: text })) }}>
          <label className="block font-semibold text-black">Doors you delivered<input value={doors} onChange={(e) => setDoors(e.target.value.replace(/\D/g, '').slice(0, 5))} inputMode="numeric" pattern="[0-9]*" required className={`${field} text-2xl font-bold`} /></label>
          {Number(doors) > 0 && <p className="text-sm text-black">{payLine(Number(doors), d.rate_per_1000_cents)} It needs {need} photos and you have {have}.</p>}
          <label className="flex min-h-11 items-start gap-3 text-base text-black"><input type="checkbox" checked={rules} onChange={(e) => setRules(e.target.checked)} required className="mt-0.5 size-6 shrink-0 accent-brand-dark" />{RULES_DONE}</label>
          <label className="block font-semibold text-black">Anything we should know (optional)<input value={text} onChange={(e) => setText(e.target.value)} maxLength={500} className={field} /></label>
          {open > 0 && <p role="status" className="text-sm font-semibold text-amber-900">{open} still waiting to send. You can finish when they are gone.</p>}
          <button type="submit" className={main} disabled={!!busy || open > 0} title={open > 0 ? 'Photos are still waiting to send.' : busy ? 'One moment: this is still working.' : undefined}>{busy === 'finish' ? 'Sending' : 'Finish the route'}</button>
          <button type="button" className={quiet} onClick={() => setPanel(null)}>Back</button>
        </form>
      ) : (
        <div className="grid grid-cols-2 gap-3">
          <button type="button" className={quiet} onClick={() => setPanel('problem')}><Flag aria-hidden="true" className="size-5" />Problem</button>
          <button type="button" className={quiet} onClick={() => setPanel('finish')}><Check aria-hidden="true" className="size-5" />Finish</button>
        </div>)}
      <Rules />
    </div>
  )
}

export const StatementLink = ({ token }: { token: string }) => <a href={`/my-statement/${token}`} className="today-hero__action gap-2"><FileText aria-hidden="true" className="size-5" />{PORTAL.statement}</a>
