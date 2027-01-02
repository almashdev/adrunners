'use client'

import { guestKey, useUploads } from '@almash/kit/uploads'
import { MultiPhoto } from '@almash/kit/uploads/picker'
import '@almash/kit/uploads/uploads.css'
import { ExternalLink, Trash2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { LandingView } from '@/features/landing/LandingView'
import { linkUploads, staffUploads } from '@/features/uploads/queue'
import { change, removePicture, type Answer, type OwnerRef } from './client'
import type { LandingPage, Results } from './model'

const input = 'mt-1 min-h-[48px] w-full rounded-xl border border-border bg-white px-3.5 py-2.5 text-base text-black focus:border-brand-dark focus:outline-none focus:ring-2 focus:ring-brand/20'
const label = 'block text-sm font-semibold text-black'
const main = 'inline-flex min-h-[48px] items-center justify-center rounded-xl bg-brand-dark px-6 font-semibold text-white transition-colors hover:bg-brand-deep disabled:opacity-60'
const quiet = 'inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-border bg-white px-5 font-semibold text-black hover:border-mid disabled:opacity-60'
const STATE: Record<LandingPage['status'], string> = { draft: 'Draft, only you see it', review: 'With us for a quick check', live: 'Live', off: 'Taken down' }
const COLOURS = ['#125C8C', '#1F6B3A', '#A3211F', '#7A3E9D', '#C2410C', '#0F7C86', '#1E2A3A', '#F2B134']

/** The campaign page: words, pictures and colour on one side, the page itself on the other. */
export function PageEditor({ who, data, onChange, staff = false }: { who: OwnerRef; data: Results; onChange: (d: Results) => void; staff?: boolean }) {
  const p = data.page, c = data.contact
  const [f, setF] = useState({ business: p?.business ?? c.business ?? '', headline: p?.headline ?? '', offer: p?.offer ?? '', points: [...(p?.points ?? []), '', '', ''].slice(0, Math.max(3, p?.points.length ?? 0)), offer_code: p?.offer_code ?? '', hours: p?.hours ?? '', phone: (p ? p.phone : c.phone) ?? '',
    address: p?.address ?? '', colour: p?.colour ?? '#125C8C', notify_email: (p ? p.notify_email : c.email) ?? '', ends_on: p?.ends_on ?? '' })
  const [busy, setBusy] = useState(''), [said, setSaid] = useState<Answer | null>(null), [note, setNote] = useState(''), dirty = useRef(false)
  // the logo and the photo go behind the person (kit uploads): the words can be typed and saved meanwhile
  const link = 'token' in who, box = link ? linkUploads : staffUploads
  useUploads(box)
  const group = (which: 'logo' | 'photo') => `page-${which}:${data.code}`, sending = box.unsent(group('logo')) + box.unsent(group('photo'))
  const now = useRef({ who, onChange })
  useEffect(() => { now.current = { who, onChange } })
  useEffect(() => {
    if (link) void linkUploads.setUser(guestKey('adrunners-link'))
    const read = () => void change(now.current.who, 'read').then((a) => { if (a.ok && a.data) now.current.onChange(a.data) })
    const off = box.onSaved((g) => { if (g === `page-logo:${data.code}` || g === `page-photo:${data.code}`) read() })
    read() // a picture may have arrived while the editor was shut
    return off
  }, [box, link, data.code])
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => { dirty.current = true; setF((x) => ({ ...x, [k]: e.target.value })) }
  async function go(name: string, call: () => Promise<Answer>) { setBusy(name); setSaid(null); const a = await call(); if (a.data) onChange(a.data); if (a.ok) dirty.current = false; setSaid(a); setBusy('') }
  const pic = (name: string | null | undefined) => (p && name ? `/c/${p.slug}/${name}` : null), live = p?.status === 'live'
  const field = (k: 'business' | 'headline' | 'offer_code' | 'phone' | 'address' | 'notify_email' | 'ends_on', text: string, more: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <div><label className={label} htmlFor={`pe-${k}`}>{text}</label><input id={`pe-${k}`} className={input} value={f[k]} onChange={set(k)} {...more} /></div>)
  const picture = (which: 'logo' | 'photo', text: string) => (
    <div className="flex items-start gap-1">
      <MultiPhoto box={box} group={group(which)} sender="pagePicture" args={{ ...who, which }} label={text} max={1} maxMb={25} accept="image/png,image/jpeg"
        shrink={false} keep={false} camera={false} alone chooseLabel={p?.[which] ? 'Change' : 'Add'} buttonClass={quiet} testId={`page-${which}`} />
      {p?.[which] && <button type="button" className="mt-6 inline-flex size-12 items-center justify-center rounded-xl text-mid hover:text-black" aria-label={`Remove the ${which}`} disabled={!!busy} onClick={() => { box.clear(group(which)); void go(which, () => removePicture(who, which)) }}><Trash2 aria-hidden="true" className="size-5" /></button>}
    </div>)
  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_340px]" data-testid="page-editor">
      <form className="space-y-4" noValidate onSubmit={(e) => { e.preventDefault(); void go('save', () => change(who, 'page_save', f)) }}>
        {p && <p className="text-sm text-mid"><strong className="text-black">{p.ended && live ? 'Ended' : STATE[p.status]}</strong>{live && !p.ended && <> at <a href={`/c/${p.slug}`} target="_blank" rel="noopener" className="inline-flex items-center gap-1 font-semibold text-brand-dark underline underline-offset-2">your page<ExternalLink aria-hidden="true" className="size-3.5" /></a></>}</p>}
        {p?.staff_note && <p role="status" className="rounded-xl border border-amber-700/25 bg-amber-50 p-3 text-sm text-black"><strong>Please change:</strong> {p.staff_note}</p>}
        {field('headline', 'Headline', { maxLength: 90, placeholder: 'Spring clean-up, booked in a minute' })}
        <div><label className={label} htmlFor="pe-offer">Your offer</label><textarea id="pe-offer" rows={2} maxLength={240} className={input} value={f.offer} onChange={set('offer')} placeholder="What people get, and until when" /></div>
        <div className="grid gap-4 sm:grid-cols-2">{field('phone', 'Phone', { type: 'tel', maxLength: 32 })}{field('offer_code', 'Offer code (optional)', { maxLength: 24 })}</div>
        <fieldset><legend className={label}>A few points (optional)</legend>
          {f.points.map((x, i) => <input key={i} aria-label={`Point ${i + 1}`} className={input} maxLength={90} value={x} onChange={(e) => setF((s) => ({ ...s, points: s.points.map((q, k) => (k === i ? e.target.value : q)) }))} />)}
          {f.points.length < 5 && <button type="button" className="mt-1 inline-flex min-h-[44px] items-center text-sm font-semibold text-brand-dark" onClick={() => setF((s) => ({ ...s, points: [...s.points, ''] }))}>Add a point</button>}
        </fieldset>
        <fieldset><legend className={label}>Colour</legend>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            {COLOURS.map((c) => <button key={c} type="button" aria-label={`Colour ${c}`} aria-pressed={f.colour.toLowerCase() === c.toLowerCase()} onClick={() => setF((s) => ({ ...s, colour: c }))} className={`size-11 rounded-full ring-offset-2 ${f.colour.toLowerCase() === c.toLowerCase() ? 'ring-2 ring-black' : 'ring-1 ring-black/10'}`} style={{ backgroundColor: c }} />)}
            <label className="inline-flex min-h-[44px] items-center gap-2 text-sm text-mid"><input type="color" value={f.colour} onChange={set('colour')} className="size-11 cursor-pointer rounded-full border-0 bg-transparent p-0" />Your own</label>
          </div>
        </fieldset>
        <div className="flex flex-wrap gap-x-8 gap-y-4">{picture('logo', 'Logo')}{picture('photo', 'Photo')}</div>
        <details className="rounded-xl border border-border bg-white px-4"><summary className="flex min-h-[48px] cursor-pointer items-center font-semibold text-black">Hours, address, end date</summary>
          <div className="space-y-4 pb-4">
            {field('business', 'Business name', { maxLength: 80 })}
            <div><label className={label} htmlFor="pe-hours">Opening hours</label><textarea id="pe-hours" rows={3} maxLength={300} className={input} value={f.hours} onChange={set('hours')} placeholder={'Monday to Friday: 9 to 5\nSaturday: 10 to 2'} /></div>
            {field('address', 'Address', { maxLength: 160 })}
            {field('notify_email', 'Send enquiries to', { type: 'email', maxLength: 254 })}
            <div>{field('ends_on', 'Last day of the offer', { type: 'date' })}<p className="mt-1 text-sm text-mid">After this day the page says the offer has ended.</p></div>
          </div>
        </details>
        <div className="flex flex-wrap items-center gap-3">
          {live && !staff ? <button type="submit" className={main} disabled={!!busy}>{busy === 'save' ? 'Saving' : 'Save changes'}</button> : <>
            <button type="button" className={main} disabled={!!busy || sending > 0} title={sending > 0 ? 'Waits for the picture to arrive.' : undefined} onClick={() => void go('publish', () => change(who, 'page_publish', { ...f, pictures: `${p?.logo ?? ''}|${p?.photo ?? ''}` }))}>{busy === 'publish' ? 'Sending' : staff ? (live ? (p?.waiting ? 'Approve the changes' : 'Save and keep live') : 'Approve and publish') : p?.checked ? 'Publish' : p?.status === 'review' ? 'Send again' : 'Publish'}</button>
            <button type="submit" className={quiet} disabled={!!busy}>{busy === 'save' ? 'Saving' : 'Save draft'}</button></>}
          {(live || p?.status === 'review') && <button type="button" className={quiet} disabled={!!busy} onClick={() => void go('off', () => change(who, 'page_off'))}>Take it down</button>}
        </div>
        {!staff && <p className="text-sm text-mid">{p?.waiting ? 'We are checking your last change. Until then your page stays as it was.' : 'We check each page before it goes live, and each change after that. A live page stays as it was until then.'}</p>}
        {staff && p && p.status !== 'draft' && <div className="flex flex-wrap items-end gap-3 border-t border-border pt-4"><div className="min-w-0 flex-1 basis-56"><label className={label} htmlFor="pe-note">Send it back with a note</label><input id="pe-note" className={input} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} /></div>
          <button type="button" className={quiet} disabled={!!busy || note.trim().length < 3} title={note.trim().length < 3 ? 'Write what to change first.' : undefined} onClick={() => void go('back', () => change(who, 'page_back', { note }))}>Send back</button></div>}
        {sending > 0 && <p className="text-sm text-mid">{live && !staff ? 'Your picture is still sending.' : 'Publish opens when your picture has arrived.'}</p>}
        <p aria-live="polite" className={`text-sm font-semibold ${said && !said.ok ? 'text-red-700' : 'text-emerald-800'}`}>{said?.message}</p>
      </form>
      <div>
        <p className="mb-2 text-sm font-semibold text-black">Preview</p>
        <div className="mx-auto max-h-[620px] max-w-[340px] overflow-y-auto rounded-[28px] border border-border bg-white shadow-sm" tabIndex={0} role="region" aria-label="Preview of your page"><LandingView preview page={{ ...f, points: f.points.filter((x) => x.trim()) }} pictures={{ logo: pic(p?.logo), photo: pic(p?.photo) }} /><div className="h-8" /></div>
      </div>
    </div>
  )
}
