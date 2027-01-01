/* eslint-disable @next/next/no-img-element -- pictures from our own route, never the optimizer */
import { Check, Clock, MapPin, MessageSquare, Phone, Ticket } from 'lucide-react'
import type { ReactNode } from 'react'
import { onColour, readable } from '@/features/design/colour'
import { mapsHref, phoneShown, telHref, type PublicPage } from '@/features/results/model'

// One campaign on one page: who, the offer, how to reach them. The same component draws the public page (/c/<slug>), the
// live preview in the editor and the staff check, so what is checked is what people see.
export interface Pictures { logo: string | null; photo: string | null }
type View = Pick<PublicPage, 'business' | 'headline' | 'offer' | 'points' | 'offer_code' | 'hours' | 'phone' | 'address' | 'colour'>

const tap = 'inline-flex min-h-[52px] flex-1 items-center justify-center gap-2 rounded-2xl px-5 text-base font-semibold transition-transform duration-150 active:scale-[0.98] motion-reduce:transition-none'

export function LandingView({ page: p, pictures, form, preview = false }: { page: View; pictures: Pictures; form?: ReactNode; preview?: boolean }) {
  const on = onColour(p.colour), text = readable(p.colour), link = (href: string) => (preview ? {} : { href })
  const dark = on === '#FFFFFF', Tag = preview ? 'p' : 'h1'
  return (
    <div className="bg-white text-black" data-testid="landing-view">
      <header style={{ backgroundColor: p.colour, color: on }} className="relative overflow-hidden">
        <div aria-hidden="true" className="absolute -right-24 -top-28 size-80 rounded-full" style={{ backgroundColor: on, opacity: 0.07 }} />
        <div className="relative mx-auto max-w-2xl px-5 pb-20 pt-6 sm:px-8 sm:pt-10">
          <div className="flex min-h-12 items-center gap-3">
            {pictures.logo && <span className="flex h-14 max-w-40 items-center rounded-xl bg-white p-2"><img src={pictures.logo} alt={`${p.business} logo`} className="max-h-10 w-auto max-w-36 object-contain" /></span>}
            {!pictures.logo && <span className="text-lg font-semibold">{p.business || 'Your business'}</span>}
          </div>
          <Tag className="mt-8 text-balance font-display text-[2.1rem] font-extrabold leading-[1.08] tracking-tight sm:text-5xl">{p.headline || 'Your headline'}</Tag>
          {pictures.logo && <p className="mt-3 text-base font-semibold opacity-90">{p.business}</p>}
        </div>
      </header>
      <div className="mx-auto max-w-2xl px-5 sm:px-8">
        <section aria-label="The offer" className="relative -mt-12 rounded-3xl bg-white p-6 shadow-[0_18px_50px_-18px_rgb(0_0_0/0.35)] ring-1 ring-black/5">
          <p className="whitespace-pre-line text-xl font-semibold leading-snug text-black">{p.offer || 'What people get when they come to you'}</p>
          {p.offer_code && <p className="mt-4 flex items-center gap-3 rounded-2xl border-2 border-dashed border-black/20 px-4 py-3"><Ticket aria-hidden="true" className="size-5 shrink-0" style={{ color: text }} />
            <span className="text-sm text-black/70">Say this code<strong className="block select-all font-display text-xl font-extrabold tracking-wide text-black">{p.offer_code}</strong></span></p>}
          <div className="mt-5 flex flex-wrap gap-3">
            {p.phone && <a {...link(telHref(p.phone))} data-tap="call" className={tap} style={{ backgroundColor: p.colour, color: on, boxShadow: dark ? undefined : 'inset 0 0 0 1px rgb(0 0 0 / 0.15)' }}><Phone aria-hidden="true" className="size-5" />Call</a>}
            {p.address && <a {...link(mapsHref(p.address))} data-tap="directions" target={preview ? undefined : '_blank'} rel="noopener noreferrer" className={`${tap} bg-white text-black ring-1 ring-inset ring-black/15`}><MapPin aria-hidden="true" className="size-5" />Directions</a>}
            {!p.phone && !p.address && <a {...link('#write')} className={tap} style={{ backgroundColor: p.colour, color: on }}><MessageSquare aria-hidden="true" className="size-5" />Send a message</a>}
          </div>
        </section>
        {p.points.length > 0 && <ul className="mt-9 space-y-3.5">{p.points.map((x, i) => <li key={i} className="flex gap-3 text-lg leading-snug"><span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full" style={{ backgroundColor: p.colour, color: on }}><Check aria-hidden="true" className="size-4" strokeWidth={3} /></span>{x}</li>)}</ul>}
        {pictures.photo && <img src={pictures.photo} alt="" className="mt-9 aspect-[3/2] w-full rounded-3xl object-cover" />}
        {(p.hours || p.address || p.phone) && <dl className="mt-9 grid gap-5 border-t border-black/10 pt-7 text-base sm:grid-cols-2">
          {p.hours && <div className="relative pl-8"><dt className="text-sm font-semibold text-black/65"><Clock aria-hidden="true" className="absolute left-0 top-0.5 size-5" style={{ color: text }} />Opening hours</dt><dd className="whitespace-pre-line">{p.hours}</dd></div>}
          {p.address && <div className="relative pl-8"><dt className="text-sm font-semibold text-black/65"><MapPin aria-hidden="true" className="absolute left-0 top-0.5 size-5" style={{ color: text }} />Find us</dt><dd>{p.address}</dd></div>}
          {p.phone && <div className="relative pl-8"><dt className="text-sm font-semibold text-black/65"><Phone aria-hidden="true" className="absolute left-0 top-0.5 size-5" style={{ color: text }} />Phone</dt><dd>{phoneShown(p.phone)}</dd></div>}
        </dl>}
        {form && <section id="write" className="mt-10 scroll-mt-6 rounded-3xl bg-cream p-6 sm:p-8" aria-labelledby="write-h"><h2 id="write-h" className="font-display text-2xl font-extrabold tracking-tight">Send a message</h2><p className="mt-1 text-base text-black/70">It goes straight to {p.business}.</p>{form}</section>}
        {preview && <div className="mt-10 rounded-3xl bg-cream p-6"><p className="font-display text-xl font-extrabold">Send a message</p><p className="mt-1 text-sm text-black/70">People fill in their name, a way to reach them and a message. It is emailed to you.</p></div>}
      </div>
    </div>
  )
}
