'use client'

import { useRouter } from 'next/navigation'
import { useRef, useState, type FormEvent, type PointerEvent } from 'react'
import { initialsOf, KIND_WORD, named, shown, type SignPage } from './model'
import { PdfPages } from './PdfPages'
import { PlaceText } from './PlaceText'
import { post } from './post'

const input = 'mt-1 min-h-[48px] w-full rounded-lg border border-mid/50 bg-white px-3 py-2 text-base text-black'
const tab = 'inline-flex min-h-[44px] flex-1 items-center justify-center rounded-lg border px-4 text-sm font-semibold'

/** The signer's page: the PDF with their places marked, the same places as plain fields under it, the signature and consent. */
export function SignForm({ token, doc, today, consent }: { token: string; doc: SignPage; today: string; consent: string }) {
  const router = useRouter()
  const [values, setValues] = useState<Record<string, string>>({})
  const [name, setName] = useState('')
  const [method, setMethod] = useState<'typed' | 'drawn'>('typed')
  const [agree, setAgree] = useState(false)
  const [inked, setInked] = useState(false)
  const [state, setState] = useState<{ busy: boolean; error?: string }>({ busy: false })
  const [tried, setTried] = useState(false)
  const pad = useRef<HTMLCanvasElement>(null)
  const mine = doc.fields.filter((f) => f.kind === 'text' || f.kind === 'check')
  const missing = [...mine.filter((f) => f.required && !values[f.id]?.trim()).map((f) => `Fill in ${f.label || `the place on page ${f.page}`}.`), ...(name.trim() ? [] : ['Type your full name.']), ...(method === 'drawn' && !inked ? ['Draw your signature.'] : []), ...(agree ? [] : ['Tick the box to agree.'])]
  const set = (id: string, v: string) => setValues((all) => ({ ...all, [id]: v }))
  const go = (id: string) => { const el = document.getElementById(id); el?.scrollIntoView({ block: 'center' }); el?.focus({ preventScroll: true }) }
  // what is missing goes away as they fill it in
  const error = tried && missing.length ? missing.join(' ') : state.error
  async function sign(e: FormEvent) {
    e.preventDefault()
    setTried(true)
    if (missing.length) return
    setState({ busy: true })
    const r = await post(`/api/sign/${token}`, { method, signed_name: name, drawing: method === 'drawn' ? pad.current?.toDataURL('image/png') : undefined, consent: agree, content_sha256: doc.content_sha256, values })
    if (!r.ok) return setState({ busy: false, error: r.message })
    router.refresh(); window.scrollTo({ top: 0 })
  }
  return (
    <form onSubmit={(e) => void sign(e)} className="space-y-10" noValidate>
      <section aria-labelledby="sg-read"><h2 id="sg-read" className="font-display text-xl font-bold text-black">1. Read it</h2>
        <p className="mb-4 mt-1 text-mid">Your places are marked. Tap one to fill it in. <a href={`/api/sign/${token}`} className="font-semibold text-brand-dark underline underline-offset-2">Download the PDF</a></p>
        <PdfPages url={`/api/sign/${token}`} over={(n) => doc.fields.filter((f) => f.page === n).map((f) => {
          const text = f.kind === 'signature' && method === 'drawn' ? (inked ? 'Signed below' : null) : shown(f, { name: f.kind === 'signature' ? name.trim() : doc.signer_name, date: today, initials: initialsOf(doc.signer_name), values })
          return <button key={f.id} type="button" onClick={() => go(f.kind === 'text' || f.kind === 'check' ? `sg-${f.id}` : 'sg-name')} aria-label={named(`Go to ${f.label || KIND_WORD[f.kind]}`, text)} data-testid="sign-place"
            className="absolute flex items-center overflow-hidden rounded-sm border-2 border-brand-dark bg-brand-light/60 text-left" style={{ left: `${f.x * 100}%`, top: `${f.y * 100}%`, width: `${f.w * 100}%`, height: `${f.h * 100}%` }}>{text && <PlaceText kind={f.kind} h={f.h}>{text}</PlaceText>}</button>
        })} /></section>
      {mine.length > 0 && (
        <section aria-labelledby="sg-fill" className="space-y-4"><h2 id="sg-fill" className="font-display text-xl font-bold text-black">2. Fill in your places</h2>
          {mine.map((f) => f.kind === 'check'
            ? <label key={f.id} className="flex min-h-[44px] items-center gap-3 text-black"><input id={`sg-${f.id}`} type="checkbox" className="size-6 shrink-0" checked={!!values[f.id]} onChange={(e) => set(f.id, e.target.checked ? 'yes' : '')} />{f.label || `Tick box on page ${f.page}`}{f.required ? '' : ' (optional)'}</label>
            : <label key={f.id} className="block text-sm font-semibold text-black">{f.label || `Text on page ${f.page}`}{f.required ? '' : ' (optional)'}<input id={`sg-${f.id}`} value={values[f.id] ?? ''} maxLength={500} onChange={(e) => set(f.id, e.target.value)} className={input} /></label>)}
        </section>)}
      <section aria-labelledby="sg-sign" className="space-y-4 rounded-2xl border border-border bg-cream p-5 sm:p-6"><h2 id="sg-sign" className="font-display text-xl font-bold text-black">{mine.length ? 3 : 2}. Sign</h2>
        <label className="block text-sm font-semibold text-black">Your full name, as on the document: {doc.signer_name}<input id="sg-name" value={name} autoComplete="name" maxLength={120} onChange={(e) => setName(e.target.value)} className={input} /></label>
        <div role="group" aria-label="How you sign" className="flex gap-2">{(['typed', 'drawn'] as const).map((m) => <button key={m} type="button" aria-pressed={method === m} onClick={() => { setMethod(m); setInked(false) }} className={`${tab} ${method === m ? 'border-brand-dark bg-brand-dark text-white' : 'border-mid/50 bg-white text-black'}`}>{m === 'typed' ? 'Use my typed name' : 'Draw my signature'}</button>)}</div>
        {method === 'drawn' && <DrawPad pad={pad} inked={inked} setInked={setInked} />}
        <label className="flex min-h-[44px] items-start gap-3 text-black"><input type="checkbox" className="mt-0.5 size-6 shrink-0" checked={agree} onChange={(e) => setAgree(e.target.checked)} />{consent}</label>
        <button type="submit" disabled={state.busy} className="inline-flex min-h-[48px] w-full items-center justify-center rounded-xl bg-brand-dark px-6 font-semibold text-white hover:bg-brand-deep disabled:opacity-60 sm:w-auto">{state.busy ? 'Signing' : 'Sign and finish'}</button>
        {error && <p role="alert" className="text-sm font-semibold text-red-700">{error}</p>}
      </section>
    </form>
  )
}

function DrawPad({ pad, inked, setInked }: { pad: React.RefObject<HTMLCanvasElement | null>; inked: boolean; setInked: (v: boolean) => void }) {
  const on = useRef(false)
  const at = (e: PointerEvent<HTMLCanvasElement>) => { const r = e.currentTarget.getBoundingClientRect(); return [((e.clientX - r.left) / r.width) * 900, ((e.clientY - r.top) / r.height) * 300] as const }
  function down(e: PointerEvent<HTMLCanvasElement>) {
    const c = e.currentTarget.getContext('2d')
    if (!c) return
    e.currentTarget.setPointerCapture(e.pointerId); on.current = true
    c.lineWidth = 6; c.lineCap = 'round'; c.lineJoin = 'round'; c.strokeStyle = 'rgb(13, 26, 102)'
    c.beginPath(); c.moveTo(...at(e))
  }
  function move(e: PointerEvent<HTMLCanvasElement>) { const c = e.currentTarget.getContext('2d'); if (!on.current || !c) return; c.lineTo(...at(e)); c.stroke(); if (!inked) setInked(true) }
  const up = () => { on.current = false }
  return (
    <div className="max-w-xl"><canvas ref={pad} width={900} height={300} data-testid="sign-pad" role="img" aria-label="Draw your signature here with a finger or the mouse. You can use your typed name instead." onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} className="aspect-[3/1] w-full touch-none rounded-lg border border-mid/50 bg-white" />
      <button type="button" onClick={() => { pad.current?.getContext('2d')?.clearRect(0, 0, 900, 300); setInked(false) }} className="min-h-[44px] text-sm font-semibold text-brand-dark underline underline-offset-2">Clear and draw again</button></div>
  )
}
