/* eslint-disable @next/next/no-img-element -- pictures from this device or our own route, never the optimizer */
'use client'

import { ArrowLeft, ArrowRight, Check as Tick, CircleAlert, CircleCheck, Download, FileCheck2, ImagePlus, OctagonAlert, RotateCcw, Trash2 } from 'lucide-react'
import Link from 'next/link'
import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react'
import { shrink } from '@/features/results/client'
import { SentNotice } from '@/features/site/forms'
import { HEAD_FACES, layout, LIMITS, printChecks, SIZES, SLOTS, STYLES, toSvg, type Check, type Design, type Faces, type PictureId, type Pictures } from './engine'
import { readDesign, startDesign, TEMPLATES } from './model'

// The hanger designer. The browser draws the preview with the same engine the server prints from; the design and the
// pictures stay in this browser until the person downloads the file or puts it on a request.
export interface OpenRequest { number: string; token: string; area: string | null }
type Pic = { url: string; w: number; h: number }
type Pics = Partial<Record<PictureId, Pic>>
const KEY = 'adr_design'
const TABS = [['layout', 'Layout'], ['words', 'Words'], ['look', 'Colours'], ['pictures', 'Pictures']] as const
type Tab = (typeof TABS)[number][0]
const PALETTES: Array<[string, string]> = [['#125C8C', '#FFD23F'], ['#1F6B3A', '#F6D34B'], ['#A3211F', '#FFC93C'], ['#26323F', '#F28C28'], ['#0F7C86', '#FFD166'], ['#6B2150', '#F9C5D1'], ['#3B3A8F', '#FFCB47'], ['#1B1B1F', '#C6F135']]

const input = 'mt-1 w-full rounded-xl border border-border bg-white px-3.5 py-2.5 min-h-[48px] text-base text-black focus:border-brand-dark focus:outline-none focus:ring-2 focus:ring-brand/20'
const label = 'block text-sm font-semibold text-black'
const main = 'inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-brand-dark px-5 font-semibold text-white transition-colors hover:bg-brand-deep disabled:opacity-60'
const quiet = 'inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-border bg-white px-5 font-semibold text-black hover:border-mid disabled:opacity-60'
const chip = (on: boolean) => `inline-flex min-h-[44px] items-center rounded-xl border px-4 text-sm font-semibold transition-colors ${on ? 'border-brand-dark bg-brand-light text-black' : 'border-border bg-white text-mid hover:border-mid'}`

const dims = (p: Pics): Pictures => Object.fromEntries(Object.entries(p).map(([k, v]) => [k, { w: v.w, h: v.h }]))
const urls = (p: Pics): Partial<Record<PictureId, string>> => Object.fromEntries(Object.entries(p).map(([k, v]) => [k, v.url]))
const Art = ({ svg, className = '' }: { svg: string; className?: string }) => <div className={`[&>svg]:block [&>svg]:h-full [&>svg]:w-full ${className}`} dangerouslySetInnerHTML={{ __html: svg }} />

/** What the browser kept from last time. Read through the same cleaner the server uses. */
function kept(): { design: Design; pics: Pics } | null {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? 'null') as { design?: unknown; pics?: Record<string, Pic> } | null, design = readDesign(raw?.design)
    if (!design) return null
    const pics: Pics = {}
    for (const id of ['logo', 'photo'] as const) { const p = raw?.pics?.[id]; if (p && /^data:image\/(png|jpeg);base64,/.test(p.url) && p.w > 0 && p.h > 0) pics[id] = p }
    return { design, pics }
  } catch { return null }
}

/** `counted`: our own web address is ready, so a design on a request gets the code that counts scans. */
export function Designer({ requests, counted }: { requests: OpenRequest[]; counted: boolean }) {
  const [faces, setFaces] = useState<Faces | null>(null), [d, setD] = useState<Design | null>(null), [pics, setPics] = useState<Pics>({}), [ready, setReady] = useState(false)
  const [tab, setTab] = useState<Tab>('words'), [side, setSide] = useState(0), [guides, setGuides] = useState(false), [target, setTarget] = useState<{ token: string; number: string; qr: string } | null>(null)
  const [busy, setBusy] = useState(''), [said, setSaid] = useState<{ ok: boolean; text: string } | null>(null), [done, setDone] = useState<{ text: string; token: string } | null>(null), [ask, setAsk] = useState(false), [full, setFull] = useState(false)
  const attached = useRef(false)

  async function aim(token: string): Promise<boolean> {
    const j = await fetch('/api/results', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token, do: 'read' }) }).then((r) => r.json()).catch(() => null) as { ok?: boolean; data?: { number: string; scan_url: string | null } } | null
    if (!j?.ok || !j.data) { setSaid({ ok: false, text: 'That request was not found. You can still design and download.' }); return false }
    setTarget({ token, number: j.data.number, qr: j.data.scan_url ?? '' })
    return true
  }
  useEffect(() => {
    void import('./glyphs.json').then((m) => setFaces((m.default ?? m) as unknown as Faces)).catch(() => setSaid({ ok: false, text: 'The designer did not load. Check your connection and reload the page.' }))
    queueMicrotask(() => {
      const k = kept(); if (k) { setD(k.design); setPics(k.pics) }
      setReady(true)
      const token = /^#request=([0-9a-f]{64})$/.exec(window.location.hash)?.[1]
      if (token) void aim(token)
    })
  }, [])
  // kept after each pause in typing; a picture that does not fit in the browser's store is left out, never the words
  useEffect(() => {
    if (!d || attached.current) return
    const t = setTimeout(() => {
      try { localStorage.setItem(KEY, JSON.stringify({ design: d, pics })) } catch { try { localStorage.setItem(KEY, JSON.stringify({ design: d, pics: pics.logo ? { logo: pics.logo } : {} })) } catch { /* private window: nothing is kept */ } }
    }, 400)
    return () => clearTimeout(t)
  }, [d, pics])

  const calm = useDeferredValue(d), drawn = useMemo(() => {
    if (!faces || !calm) return null
    const x = target ? { ...calm, qr: target.qr } : calm, sides = layout(x, faces, dims(pics))
    return { sides, checks: printChecks(x, sides), svg: sides.map((s, i) => toSvg(s, urls(pics), { title: i ? 'Back of your design' : 'Front of your design', id: `s${i}`, guides, hole: x.slot === 'door_hanger' })) }
  }, [faces, calm, pics, target, guides])
  const set = <K extends keyof Design>(k: K, v: Design[K]) => { setSaid(null); setD((x) => (x ? { ...x, [k]: v } : x)) }

  if (done) return (
    <SentNotice className="mx-auto max-w-xl py-10 text-center" data-testid="design-attached"><CircleCheck aria-hidden="true" className="mx-auto size-14 text-emerald-700" /><h1 className="mt-4 font-display text-3xl font-extrabold tracking-tight text-black">Your design is in</h1>
      <p className="mt-3 text-lg text-mid">{done.text}</p><div className="mt-6 flex flex-wrap justify-center gap-3"><Link href={`/my-request/${done.token}`} className={main}>Open my request</Link><button type="button" className={quiet} onClick={() => { setDone(null); attached.current = false }}>Keep editing</button></div></SentNotice>)

  if (!d) return (
    <div>
      <h1 className="font-display text-3xl font-extrabold tracking-tight text-black sm:text-5xl">Design your door hanger</h1>
      <p className="mt-3 max-w-2xl text-lg text-mid">Pick your trade. Change the words, add your logo, download the print file. Free, no account.</p>
      {said && <p role="alert" className="mt-4 font-semibold text-red-700">{said.text}</p>}
      <div className="@container"><ul className="mt-8 grid grid-cols-2 gap-4 @max-[16rem]:grid-cols-1 sm:grid-cols-4 lg:grid-cols-6" data-testid="templates">
        {TEMPLATES.map((t) => (
          <li key={t.id}><button type="button" disabled={!ready || !faces} onClick={() => { setD(startDesign(t.id)); setTab('words'); window.scrollTo({ top: 0 }) }} className="group block w-full rounded-2xl p-2 text-left @max-[16rem]:flex @max-[16rem]:items-center @max-[16rem]:gap-4 outline-none focus-visible:ring-2 focus-visible:ring-brand-dark">
            <span className="block shrink-0 overflow-hidden rounded-xl bg-white shadow-sm @max-[16rem]:w-1/4 ring-1 ring-black/10 transition-transform duration-200 group-active:scale-[0.98] motion-reduce:transition-none [@media(hover:hover)]:group-hover:-translate-y-1" style={{ aspectRatio: '4 / 9' }}>{faces ? <Thumb id={t.id} faces={faces} /> : <span className="block h-full w-full animate-pulse bg-black/5 motion-reduce:animate-none" />}</span>
            <span className="mt-2 block min-w-0 text-center text-sm font-semibold text-black @max-[16rem]:text-left">{t.label}</span></button></li>))}
      </ul></div>
    </div>)

  const checks = drawn?.checks ?? [], stops = checks.filter((c) => c.level === 'stop'), warns = checks.filter((c) => c.level === 'warn'), at = Math.min(side, (drawn?.svg.length ?? 1) - 1)
  const payload = () => ({ design: target ? { ...d, qr: target.qr } : d, pictures: urls(pics) })
  async function download() {
    setBusy('pdf'); setSaid(null)
    try {
      const r = await fetch('/api/design/pdf', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload()) })
      if (!r.ok) setSaid({ ok: false, text: ((await r.json().catch(() => null)) as { message?: string } | null)?.message ?? 'The file could not be made. Try again in a moment.' })
      else { const a = document.createElement('a'), u = URL.createObjectURL(await r.blob()); a.href = u; a.download = /filename="([^"]+)"/.exec(r.headers.get('content-disposition') ?? '')?.[1] ?? 'door-hanger.pdf'; a.click(); setTimeout(() => URL.revokeObjectURL(u), 10_000); setSaid({ ok: true, text: 'Your print file is downloaded.' }) }
    } catch { setSaid({ ok: false, text: 'We could not reach the site. Check your connection and try again.' }) }
    setBusy('')
  }
  async function attach(token: string) {
    setBusy('attach'); setSaid(null)
    try {
      const j = await fetch('/api/design/attach', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...payload(), token }) }).then((r) => r.json()) as { ok?: boolean; message?: string }
      if (j.ok) { attached.current = true; try { localStorage.removeItem(KEY) } catch { /* nothing kept */ } setDone({ text: j.message ?? '', token }); window.scrollTo({ top: 0 }) } else setSaid({ ok: false, text: j.message ?? 'That did not go through. Try again in a moment.' })
    } catch { setSaid({ ok: false, text: 'We could not reach the site. Check your connection and try again.' }) }
    setBusy('')
  }
  const use = () => { if (target) void attach(target.token); else setAsk(!ask) }
  async function picture(id: PictureId, file: File) {
    setBusy(id); setSaid(null)
    try {
      const b = await shrink(file, id === 'logo' ? 1200 : 2400, id === 'logo'), bmp = await createImageBitmap(b), size = { w: bmp.width, h: bmp.height }; bmp.close()
      const url = await new Promise<string>((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.onerror = no; r.readAsDataURL(b) })
      setPics((p) => ({ ...p, [id]: { url, ...size } }))
    } catch { setSaid({ ok: false, text: 'That picture could not be read. Pick a PNG or JPEG.' }) }
    setBusy('')
  }
  const text = (k: 'business' | 'headline' | 'offer' | 'code' | 'phone' | 'web' | 'address' | 'fine' | 'backTitle' | 'qrLabel', name: string, more: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <div><label htmlFor={`d-${k}`} className={label}>{name}</label><input id={`d-${k}`} className={input} maxLength={LIMITS[k]} value={d[k]} onChange={(e) => set(k, e.target.value)} {...more} /></div>)
  const chips = <T extends string>(name: string, list: ReadonlyArray<{ id: T; label: string }>, value: T, pick: (v: T) => void) => (
    <fieldset><legend className={label}>{name}</legend><div className="mt-2 flex flex-wrap gap-2">{list.map((x) => <button key={x.id} type="button" aria-pressed={value === x.id} onClick={() => pick(x.id)} className={chip(value === x.id)}>{x.label}</button>)}</div></fieldset>)

  const panel = tab === 'words' ? (<>
    {text('headline', 'Headline')}{text('offer', 'Your offer')}{text('business', 'Business name', { autoComplete: 'organization' })}
    <div className="grid gap-4 sm:grid-cols-2">{text('phone', 'Phone', { type: 'tel', autoComplete: 'tel' })}{text('web', 'Web address', { inputMode: 'url', autoCapitalize: 'none', placeholder: 'yourbusiness.ca' })}</div>
    <p className="text-sm text-mid">{!counted ? 'Your web address also makes the QR code.' : target ? <>The QR code counts scans for request <strong className="text-black">{target.number}</strong> and opens your web address.</> : 'Your web address also makes the QR code. Put the design on a request and the code counts each scan.'}</p>
    <fieldset><legend className={label}>What you do</legend>{Array.from({ length: Math.min(LIMITS.points, Math.max(2, d.points.length)) }, (_, i) => <input key={i} aria-label={`Line ${i + 1}`} className={input} maxLength={LIMITS.point} value={d.points[i] ?? ''} onChange={(e) => { const p = [...d.points]; p[i] = e.target.value; set('points', p) }} />)}
      {d.points.length < LIMITS.points && <button type="button" onClick={() => set('points', [...d.points, ''])} className="inline-flex min-h-[44px] items-center text-sm font-semibold text-brand-dark">Add a line</button>}</fieldset>
    <details className="rounded-xl border border-border bg-white px-4"><summary className="flex min-h-[48px] cursor-pointer items-center font-semibold text-black">Offer code, address, small print</summary><div className="space-y-4 pb-4">{text('code', 'Offer code')}{text('address', 'Address')}{text('fine', 'Small print')}{text('qrLabel', 'Words by the QR code')}</div></details>
    <div className="rounded-xl border border-border bg-white px-4 py-1"><label className="flex min-h-[48px] cursor-pointer items-center justify-between gap-4 font-semibold text-black">Print on the back too<input type="checkbox" className="size-5 accent-brand-dark" checked={d.back} onChange={(e) => { set('back', e.target.checked); setSide(e.target.checked ? 1 : 0) }} /></label>
      {d.back && <div className="space-y-4 pb-4">{text('backTitle', 'Title on the back')}<div><label htmlFor="d-back" className={label}>A few words about you</label><textarea id="d-back" rows={4} maxLength={LIMITS.backText} className={input} value={d.backText} onFocus={() => setSide(1)} onChange={(e) => set('backText', e.target.value)} /></div></div>}</div>
  </>) : tab === 'layout' ? (<>
    {chips('Piece', SLOTS, d.slot, (v) => set('slot', v))}{chips('Size', SIZES, d.size, (v) => set('size', v))}{chips('Style', STYLES, d.style, (v) => set('style', v))}{chips('Headline letters', HEAD_FACES, d.face, (v) => set('face', v))}
    <button type="button" className={quiet} onClick={() => { if (window.confirm('Start over with another trade? Your words here are cleared.')) { try { localStorage.removeItem(KEY) } catch { /* nothing kept */ } setD(null); setPics({}); setSide(0) } }}><RotateCcw aria-hidden="true" className="size-5" />Start over</button>
  </>) : tab === 'look' ? (<>
    <fieldset><legend className={label}>Colour pairs</legend><div className="mt-2 grid grid-cols-4 gap-3">{PALETTES.map(([a, b]) => { const on = d.main === a && d.accent === b; return <button key={a} type="button" aria-pressed={on} aria-label={`Colours ${a} and ${b}`} onClick={() => setD({ ...d, main: a, accent: b })} className={`relative h-14 overflow-hidden rounded-xl ring-offset-2 ${on ? 'ring-2 ring-black' : 'ring-1 ring-black/10'}`} style={{ background: `linear-gradient(115deg, ${a} 62%, ${b} 62%)` }}>{on && <Tick aria-hidden="true" className="absolute left-3 top-1/2 size-5 -translate-y-1/2 text-white" strokeWidth={3} />}</button> })}</div></fieldset>
    <div className="grid grid-cols-2 gap-4">{([['main', 'Main colour'], ['accent', 'Offer colour']] as const).map(([k, n]) => <label key={k} className={label}>{n}<input type="color" value={d[k]} onChange={(e) => set(k, e.target.value.toUpperCase())} className="mt-1 block h-14 w-full cursor-pointer rounded-xl border border-border bg-white p-1.5" /></label>)}</div>
  </>) : (<>
    {(['logo', 'photo'] as const).map((id) => <div key={id} className="flex items-center gap-4 rounded-xl border border-border bg-white p-4">
      <div className="flex size-20 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-cream">{pics[id] ? <img src={pics[id]!.url} alt={`Your ${id}`} className={`size-full ${id === 'logo' ? 'object-contain p-1' : 'object-cover'}`} /> : <ImagePlus aria-hidden="true" className="size-7 text-mid" />}</div>
      <div className="min-w-0 flex-1"><p className="font-semibold text-black">{id === 'logo' ? 'Logo' : 'Photo'}</p><p className="text-sm text-mid">{id === 'logo' ? 'PNG or JPEG' : 'Your own photo, the larger the better'}</p></div>
      <label className={`${quiet} cursor-pointer px-4 focus-within:ring-2 focus-within:ring-brand`}>{busy === id ? 'Adding' : pics[id] ? 'Change' : 'Add'}<input type="file" accept="image/png,image/jpeg" aria-label={`Add your ${id}`} className="sr-only" disabled={!!busy} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void picture(id, f) }} /></label>
      {pics[id] && <button type="button" aria-label={`Remove the ${id}`} className="inline-flex size-11 items-center justify-center rounded-xl text-mid hover:text-black" onClick={() => setPics((p) => { const n = { ...p }; delete n[id]; return n })}><Trash2 aria-hidden="true" className="size-5" /></button>}</div>)}
    <p className="text-sm text-mid">Use pictures that are yours. They stay on this device until you download or send the design.</p>
  </>)

  const mark = (c: Check) => (c.level === 'stop' ? <OctagonAlert aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-red-700" /> : c.level === 'warn' ? <CircleAlert aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-amber-700" /> : <CircleCheck aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-emerald-700" />)
  return (
    <div data-testid="designer">
      <div className="flex flex-wrap items-end justify-between gap-3"><h1 className="font-display text-2xl font-extrabold tracking-tight text-black sm:text-4xl">Design your door hanger</h1><p className="text-sm text-mid">{target ? `For request ${target.number}` : 'Saved on this device as you go'}</p></div>
      <div className="mt-5 grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] xl:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        <div className="z-10 max-lg:sticky max-lg:top-16 max-lg:-mx-4 max-lg:bg-cream max-lg:px-4 max-lg:py-2 lg:order-2">
          <div className="max-lg:flex max-lg:items-center max-lg:justify-center max-lg:gap-4 lg:sticky lg:top-24">
            <div className="flex items-start justify-center gap-4 lg:gap-6" data-testid="design-preview">
              {drawn ? drawn.svg.map((s, i) => <button key={i} type="button" onClick={() => { setSide(i); setFull(!full) }} aria-label={full ? 'Smaller preview' : 'Larger preview'} className={`${i === at ? '' : 'max-lg:hidden'} overflow-hidden rounded-lg shadow-[0_12px_40px_-12px_rgb(0_0_0/0.45)] ring-1 ring-black/10 lg:cursor-default`} style={{ aspectRatio: `${drawn.sides[i]!.w} / ${drawn.sides[i]!.h}` }}><Art svg={s} className={full ? 'h-[72dvh] lg:h-[min(66dvh,640px)]' : 'h-[28dvh] lg:h-[min(66dvh,640px)]'} /></button>)
                : <div className="h-[28dvh] w-28 animate-pulse rounded-lg bg-black/5 motion-reduce:animate-none lg:h-[60dvh] lg:w-60" />}
            </div>
            <div className="flex gap-2 max-lg:flex-col lg:mt-4 lg:justify-center">
              {d.back && <div className="flex flex-col gap-2 lg:hidden">{['Front', 'Back'].map((n, i) => <button key={n} type="button" aria-pressed={at === i} onClick={() => setSide(i)} className={chip(at === i)}>{n}</button>)}</div>}
              <button type="button" aria-pressed={guides} onClick={() => setGuides(!guides)} className={chip(guides)}>Safe area</button></div>
          </div>
        </div>
        <div className="lg:order-1">
          <div role="tablist" aria-label="Parts of the design" className="grid grid-cols-4 gap-1 rounded-2xl bg-black/5 p-1">{TABS.map(([id, n]) => <button key={id} id={`tab-${id}`} type="button" role="tab" aria-selected={tab === id} aria-controls="design-panel" onClick={() => setTab(id)} className={`min-h-[44px] rounded-xl text-sm font-semibold ${tab === id ? 'bg-white text-black shadow-sm' : 'text-mid'}`}>{n}</button>)}</div>
          <div id="design-panel" role="tabpanel" aria-labelledby={`tab-${tab}`} className="mt-5 space-y-4 max-lg:[&_input]:scroll-mt-96 max-lg:[&_textarea]:scroll-mt-96">{panel}</div>
          <section className="mt-6 rounded-2xl border border-border bg-white p-5" aria-labelledby="chk-h" data-testid="print-checks"><h2 id="chk-h" className="flex items-center gap-2 font-display text-lg font-bold text-black"><FileCheck2 aria-hidden="true" className="size-5 text-brand-dark" />{stops.length ? `${stops.length} to fix before print` : warns.length ? 'Ready, with a tip' : 'Ready for print'}</h2>
            <ul className="mt-3 space-y-2 text-base text-black" aria-live="polite">{[...stops, ...warns, ...checks.filter((c) => c.level === 'ok')].map((c) => <li key={c.text} className="flex gap-2">{mark(c)}{c.text}</li>)}</ul></section>
          <div className="mt-6 flex flex-wrap gap-3"><button type="button" className={main} disabled={!!busy || stops.length > 0} title={stops[0]?.text} onClick={use}>{busy === 'attach' ? 'Sending your design' : target ? `Use this on ${target.number}` : 'Use this on my request'}<ArrowRight aria-hidden="true" className="size-5" /></button>
            <button type="button" className={quiet} disabled={!!busy} onClick={() => void download()}><Download aria-hidden="true" className="size-5" />{busy === 'pdf' ? 'Making the file' : 'Download the print file'}</button></div>
          {ask && !target && <div className="mt-4 rounded-2xl border border-border bg-white p-5" data-testid="design-where"><p className="font-semibold text-black">{requests.length ? 'Which request?' : 'Send a slot request, then add this design'}</p>
            {requests.length > 0 ? <div className="mt-3 flex flex-wrap gap-2">{requests.map((r) => <button key={r.token} type="button" disabled={!!busy} className={quiet} onClick={() => void attach(r.token)}>{r.number}{r.area ? `, ${r.area}` : ''}</button>)}</div> : <p className="mt-1 text-base text-mid">Your design waits on this device. After you send the request, tap Open my design on the next page. Already have a request? Open it from the link in your email.</p>}
            <Link href="/request" className={`${main} mt-4`}>Send a slot request</Link></div>}
          <p aria-live="polite" className={`mt-3 text-sm font-semibold ${said && !said.ok ? 'text-red-700' : 'text-emerald-800'}`}>{said?.text}</p>
          {target && <Link href={`/my-request/${target.token}`} className="mt-2 inline-flex min-h-[44px] items-center gap-2 text-sm font-semibold text-brand-dark"><ArrowLeft aria-hidden="true" className="size-4" />Back to my request</Link>}
        </div>
      </div>
    </div>
  )
}

/** A small front of one starting design, drawn once. */
function Thumb({ id, faces }: { id: string; faces: Faces }) {
  const svg = useMemo(() => { const d = { ...startDesign(id, { back: false, size: '4x9' }), phone: '905 555 0142', web: 'yourbusiness.ca' }; return toSvg(layout(d, faces)[0]!, {}, { title: '', id: `t-${id}`, hole: true }) }, [id, faces])
  return <Art svg={svg} className="h-full" />
}
