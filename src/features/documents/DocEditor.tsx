'use client'

import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { useRouter } from 'next/navigation'
import { sbtn, sbtn2, sinput } from '@/features/staff/styles'
import { fillKnown, findFields, onPage, KIND_WORD, MAX_FIELDS, named, nextId, problems, SIZE, type DocView, type Field, type Kind } from './model'
import { readPages, type PdfDoc } from './pdf-view'
import { PdfPages } from './PdfPages'
import { PlaceText } from './PlaceText'
import { post } from './post'
import { WhoSigns } from './WhoSigns'

const lbl = 'mb-1 block text-xs font-semibold text-mid'
const KINDS = Object.keys(KIND_WORD) as Kind[]
type Save = { state: 'saved' | 'saving' | 'error'; message?: string }

/** A draft: the places on its pages, found by the tool and checked by staff, who signs, and Send. Every change saves itself. */
export function DocEditor({ doc, find }: { doc: DocView; find: string }) {
  const router = useRouter()
  const [fields, setFields] = useState<Field[]>(doc.fields)
  const [details, setDetails] = useState({ title: doc.title, party_kind: doc.party_kind, party_id: doc.party_id ?? '', signer_name: doc.signer_name, signer_email: doc.signer_email, after_note: doc.after_note ?? '' })
  const [picked, setPicked] = useState<string | null>(null)
  const [save, setSave] = useState<Save>({ state: 'saved' })
  const [found, setFound] = useState<string | null>(null)
  const [send, setSend] = useState<{ busy: boolean; error?: string }>({ busy: false })
  const pdf = useRef<PdfDoc | null>(null)
  const version = useRef(doc.updated_at)
  const latest = useRef({ fields, details })
  useEffect(() => { latest.current = { fields, details } })

  // one save at a time, always of what is on the screen now
  const queue = useRef<Promise<boolean>>(Promise.resolve(true))
  const flush = useCallback(() => (queue.current = queue.current.then(async () => {
    setSave({ state: 'saving' })
    const r = await post<{ updated_at: string }>(`/api/staff/sign-doc/${doc.id}`, { what: 'save', ...latest.current.details, fields: latest.current.fields })
    if (r.ok) version.current = r.updated_at
    setSave(r.ok ? { state: 'saved' } : { state: 'error', message: r.message })
    return r.ok
  })), [doc.id])
  const [edits, setEdits] = useState(0)
  useEffect(() => { if (!edits) return; const t = setTimeout(() => void flush(), 700); return () => clearTimeout(t) }, [edits, flush])
  const change = useCallback((next: (f: Field[]) => Field[]) => { setFields(next); setEdits((n) => n + 1) }, [])
  const set = (id: string, p: Partial<Field>) => change((all) => all.map((f) => (f.id === id ? onPage({ ...f, ...p }) : f)))
  const edit = (p: Partial<typeof details>) => { setDetails((d) => ({ ...d, ...p })); setEdits((n) => n + 1) }

  const search = useCallback(async (replace: boolean) => {
    if (!pdf.current) return
    try {
      const got = fillKnown(findFields(await readPages(pdf.current)), { email: doc.signer_email, phone: doc.known?.phone, business: doc.known?.business })
      setFound(got.length ? `Found ${got.length} ${got.length === 1 ? 'place' : 'places'}. Check them, then send.` : 'No places found in this PDF. Add them with the buttons.')
      if (got.length && (replace || !latest.current.fields.length)) change(() => got)
    } catch { setFound('This PDF could not be searched. Add the places with the buttons.') }
  }, [change, doc.signer_email, doc.known])
  const onReady = useCallback((d: PdfDoc) => { pdf.current = d; if (!latest.current.fields.length) void search(false) }, [search])

  /** A new place in the middle of the page that is on the screen. */
  function add(kind: Kind) {
    if (fields.length >= MAX_FIELDS) return
    let page = 1, y = 0.45, most = 0
    for (const el of document.querySelectorAll<HTMLElement>('[data-page]')) {
      const r = el.getBoundingClientRect(), top = Math.max(r.top, 0), low = Math.min(r.bottom, window.innerHeight)
      if (low - top > most) { most = low - top; page = Number(el.dataset.page); y = ((top + low) / 2 - r.top) / r.height }
    }
    const [w, h] = SIZE[kind], id = nextId(fields)
    change((all) => [...all, { id, kind, who: 'signer', page, ...onPage({ x: 0.5 - w / 2, y: y - h / 2, w, h }), ...(kind === 'text' ? { required: true } : {}) }])
    setPicked(id)
  }
  const remove = (id: string) => { change((all) => all.filter((f) => f.id !== id)); setPicked(null) }
  async function sendIt() {
    setSend({ busy: true })
    if (!(await flush())) return setSend({ busy: false, error: 'It did not save, so it was not sent. Fix the message beside Saved first.' })
    const r = await post<{ mailed: boolean }>(`/api/staff/sign-doc/${doc.id}`, { what: 'send', updated_at: version.current })
    if (!r.ok) return setSend({ busy: false, error: r.message })
    router.refresh()
  }
  const wrong = useMemo(() => problems(fields), [fields])
  const at = fields.find((f) => f.id === picked)
  return (
    <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
      <div className="min-w-0">
        <p className="mb-2 flex flex-wrap items-center gap-x-3 text-sm text-mid"><span role="status">{found ?? 'Drag a place to move it, or its corner to size it. Arrow keys work too.'}</span>
          <button type="button" onClick={() => void search(true)} className="min-h-[44px] font-semibold text-brand-dark underline underline-offset-2">Find the places again</button></p>
        <div className="sticky top-[62px] z-20 mb-3 rounded-xl border border-border bg-white p-2 lg:top-2" role="toolbar" aria-label="Add a place">
          <div className="flex gap-2 overflow-x-auto lg:flex-wrap">{KINDS.map((k) => <button key={k} type="button" onClick={() => add(k)} className={`${sbtn2} min-h-[44px] shrink-0`}>Add {KIND_WORD[k].toLowerCase()}</button>)}</div>
        </div>
        <PdfPages url={`/api/staff/sign-doc/${doc.id}`} onReady={onReady} over={(n) => fields.filter((f) => f.page === n).map((f) => <Place key={f.id} f={f} name={details.signer_name} on={f.id === picked} pick={() => setPicked(f.id)} set={(p) => set(f.id, p)} remove={() => remove(f.id)} />)} />
      </div>
      <div className="space-y-4 lg:sticky lg:top-3">
        {at && (
          <section aria-labelledby="place-h" className="space-y-3 rounded-xl border-2 border-brand-dark bg-white p-4" data-testid="place-panel">
            <h2 id="place-h" className="font-display text-lg font-bold text-black">This place, page {at.page}</h2>
            <div><label className={lbl} htmlFor="pl-kind">What goes here</label><select id="pl-kind" value={at.kind} className={`${sinput} min-h-[44px]`} onChange={(e) => { const kind = e.target.value as Kind; set(at.id, { kind, who: kind === 'text' || kind === 'check' ? at.who : 'signer', value: undefined, required: kind === 'text' && at.who === 'signer' ? true : undefined }) }}>{KINDS.map((k) => <option key={k} value={k}>{KIND_WORD[k]}</option>)}</select></div>
            {(at.kind === 'text' || at.kind === 'check') && <>
              <div><label className={lbl} htmlFor="pl-who">Who fills it in</label><select id="pl-who" value={at.who} className={`${sinput} min-h-[44px]`} onChange={(e) => set(at.id, { who: e.target.value as Field['who'], value: undefined, required: e.target.value === 'signer' && at.kind === 'text' ? true : undefined })}><option value="signer">The signer</option><option value="us">AdRunners, before it is sent</option></select></div>
              <div><label className={lbl} htmlFor="pl-label">Name of this place</label><input id="pl-label" value={at.label ?? ''} maxLength={80} placeholder="Business address" onChange={(e) => set(at.id, { label: e.target.value })} className={`${sinput} min-h-[44px]`} /></div>
              {at.who === 'us' && at.kind === 'text' && <div><label className={lbl} htmlFor="pl-value">What we fill in</label><input id="pl-value" value={at.value ?? ''} maxLength={500} onChange={(e) => set(at.id, { value: e.target.value })} className={`${sinput} min-h-[44px]`} /></div>}
              {at.kind === 'check' && at.who === 'us' && <label className="flex min-h-[44px] items-center gap-2 text-sm text-black"><input type="checkbox" className="size-5" checked={!!at.value} onChange={(e) => set(at.id, { value: e.target.checked ? 'yes' : undefined })} />Ticked</label>}
              {at.who === 'signer' && <label className="flex min-h-[44px] items-center gap-2 text-sm text-black"><input type="checkbox" className="size-5" checked={!!at.required} onChange={(e) => set(at.id, { required: e.target.checked })} />The signer must fill this in</label>}
            </>}
            {(at.kind === 'name' || at.kind === 'date' || at.kind === 'initials') && <p className="text-sm text-mid">This fills itself in when they sign.</p>}
            <button type="button" onClick={() => remove(at.id)} className={`${sbtn2} min-h-[44px]`}>Remove this place</button>
          </section>)}
        <section aria-labelledby="doc-details" className="space-y-3 rounded-xl border border-border bg-white p-4">
          <h2 id="doc-details" className="font-display text-lg font-bold text-black">Details</h2>
          <div><label className={lbl} htmlFor="d-title">Title</label><input id="d-title" value={details.title} maxLength={100} onChange={(e) => edit({ title: e.target.value })} className={`${sinput} min-h-[44px]`} /></div>
          <WhoSigns value={{ party_kind: details.party_kind, party_id: details.party_id, signer_name: details.signer_name, signer_email: details.signer_email }} onChange={edit} find={find} />
          <div><label className={lbl} htmlFor="d-after">What we must do once it is signed (optional)</label><input id="d-after" value={details.after_note} maxLength={200} placeholder="Set up their account" aria-describedby="d-after-h" onChange={(e) => edit({ after_note: e.target.value })} className={`${sinput} min-h-[44px]`} />
            <p id="d-after-h" className="mt-1 text-xs text-mid">It becomes a To do when the signed copy is back. Leave it empty if nobody must act.</p></div>
        </section>
        <section aria-labelledby="doc-send" className="space-y-2 rounded-xl border border-border bg-white p-4">
          <h2 id="doc-send" className="font-display text-lg font-bold text-black">Send</h2>
          <p className="text-sm text-mid">{fields.length} {fields.length === 1 ? 'place' : 'places'}. The signer gets an email with a private link.</p>
          {wrong.length > 0 && <ul className="list-disc space-y-1 pl-5 text-sm font-semibold text-amber-900" data-testid="doc-problems">{wrong.map((w) => <li key={w}>{w}</li>)}</ul>}
          <button type="button" onClick={() => void sendIt()} disabled={send.busy || wrong.length > 0} title={wrong[0] ?? (send.busy ? 'One moment: this is still working.' : undefined)} className={`${sbtn} min-h-[44px] w-full`}>{send.busy ? 'Sending' : 'Send to be signed'}</button>
          {send.error && <p role="alert" className="text-sm font-semibold text-red-700">{send.error}</p>}
          <p role={save.state === 'error' ? 'alert' : 'status'} data-testid="doc-save" className={`text-sm ${save.state === 'error' ? 'font-semibold text-red-700' : 'text-mid'}`}>{save.state === 'error' ? `Not saved: ${save.message}` : save.state === 'saving' ? 'Saving' : 'Saved'}</p>
        </section>
      </div>
    </div>
  )
}

/** One place on a page: drag it, drag its corner, or use the arrow keys (Shift sizes it, Delete removes it). */
function Place({ f, name, on, pick, set, remove }: { f: Field; name: string; on: boolean; pick: () => void; set: (p: Partial<Field>) => void; remove: () => void }) {
  const from = useRef<{ x: number; y: number; f: Field; size: boolean; w: number; h: number } | null>(null)
  function down(e: PointerEvent<HTMLElement>, size: boolean) {
    e.preventDefault(); e.stopPropagation(); pick()
    const page = e.currentTarget.closest<HTMLElement>('[data-page]')!.getBoundingClientRect()
    from.current = { x: e.clientX, y: e.clientY, f, size, w: page.width, h: page.height }
    e.currentTarget.setPointerCapture(e.pointerId)
    if (!size) e.currentTarget.focus()
  }
  function move(e: PointerEvent<HTMLElement>) {
    const s = from.current
    if (!s) return
    const dx = (e.clientX - s.x) / s.w, dy = (e.clientY - s.y) / s.h
    set(s.size ? { w: Math.min(s.f.w + dx, 1 - s.f.x), h: Math.min(s.f.h + dy, 1 - s.f.y) } : { x: s.f.x + dx, y: s.f.y + dy })
  }
  const up = () => { from.current = null }
  function key(e: KeyboardEvent) {
    const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]
    if (d) { e.preventDefault(); set(e.shiftKey ? { w: f.w + d[0]! * 0.01, h: f.h + d[1]! * 0.005 } : { x: f.x + d[0]! * 0.005, y: f.y + d[1]! * 0.005 }) }
    else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); remove() }
  }
  const word = KIND_WORD[f.kind], text = f.who === 'us' ? (f.kind === 'check' ? (f.value ? 'X' : '') : f.value ?? '') : f.kind === 'name' ? name : f.kind === 'check' ? '' : f.label && f.kind === 'text' ? f.label : word
  return (
    <div className="absolute" style={{ left: `${f.x * 100}%`, top: `${f.y * 100}%`, width: `${f.w * 100}%`, height: `${f.h * 100}%` }}>
      <button type="button" data-testid="place" data-kind={f.kind} aria-pressed={on} aria-label={named(`${word}${f.label ? `, ${f.label}` : ''}, page ${f.page}`, text)} onClick={pick} onKeyDown={key} onPointerDown={(e) => down(e, false)} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
        className={`flex size-full cursor-move touch-none items-center overflow-hidden rounded-sm border-2 text-left before:absolute before:-inset-2 before:content-[''] ${f.who === 'us' ? 'border-emerald-700 bg-emerald-100/70' : 'border-brand-dark bg-brand-light/70'} ${on ? 'ring-2 ring-black' : ''}`}><PlaceText kind={f.kind} h={f.h}>{text}</PlaceText></button>
      {on && <span aria-hidden data-testid="place-corner" onPointerDown={(e) => down(e, true)} onPointerMove={move} onPointerUp={up} onPointerCancel={up} className="absolute -bottom-3 -right-3 z-10 size-6 cursor-nwse-resize touch-none rounded-full border-2 border-white bg-black" />}
    </div>
  )
}
