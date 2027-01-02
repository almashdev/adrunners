'use client'

import { AppleRelayNote } from '@almash/kit/forms/relay-note';
import Link from 'next/link'
import { useState } from 'react'
import { useKept } from '@almash/kit/forms/keep'
import { CaptureForm } from '@almash/kit/leads/capture'
import { phoneDigits, setting } from '@/lib/site-types'
import { Consent, sendLead, SentNotice, Trap, Turnstile } from './forms'
import { useSite } from './SiteContext'
import { CONTACT_COPY as C } from './home-copy'
import { Icon, IconTile } from './icons'
import { Arrow, btn, Section, SectionHead } from './Parts'

const serviceOptions = [
  'Door Hanger Printing + Distribution',
  'Printing Only',
  'Distribution Only',
  'Campaign Landing Page',
  'Not Sure - Need Advice',
  'Deliver for AdRunners',
]

interface ContactFormProps {
  extended?: boolean
}

export const inputClass =
  'min-h-[48px] w-full rounded-xl border border-black/20 bg-white px-4 py-3 text-base text-black transition-colors focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/25 hover:border-black/40'

export function ContactForm({ extended = false }: ContactFormProps) {
  const { site, me } = useSite()
  const [formState, setFormState, forget] = useKept('contact', {
    name: me.name,
    businessName: me.business,
    email: me.email,
    phone: me.phone,
    service: '',
    message: '',
  })
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [isSuccess, setIsSuccess] = useState(false)
  const [error, setError] = useState('')
  const [trap, setTrap] = useState('')
  const [consent, setConsent] = useState(false)
  const [token, setToken] = useState('')
  const phone = setting(site, 'phone'), digits = phoneDigits(site), email = setting(site, 'support_email')
  const contactDetails = [
    ...(digits ? [{ icon: 'call', label: 'Phone', value: phone, href: `tel:${digits}` }] : []),
    ...(email ? [{ icon: 'mail', label: 'Email', value: email, href: `mailto:${email}` }] : []),
    { icon: 'map', label: 'Service Area', value: C.area, href: null as string | null },
  ]

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    const missing = [!formState.name.trim() && 'your name', !formState.businessName.trim() && 'your business name', !/^\S+@\S+\.\S+$/.test(formState.email.trim()) && 'a valid email address', !formState.service && 'the service you need'].filter(Boolean)
    if (missing.length) return setError(`Still needed: ${missing.join(', ')}.`)
    setIsSubmitting(true)
    setError('')

    const sent = await sendLead({
      kind: 'contact', name: formState.name, business_name: formState.businessName, email: formState.email, phone: formState.phone,
      service: formState.service, message: formState.message, consent_marketing: consent, website: trap, turnstile: token,
    })
    if (sent.ok) { forget(); setIsSuccess(true) }
    else setError(sent.message ?? '')
    setIsSubmitting(false)
  }

  const set = (k: keyof typeof formState) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setFormState((p) => ({ ...p, [k]: e.target.value }))
  const text = (k: 'name' | 'businessName' | 'email' | 'phone', label: string, more: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <div className="min-w-0"><label htmlFor={`ct-${k}`} className="mb-1.5 block text-sm font-semibold text-black">{label}{more.required ? '' : ' (optional)'}</label><input id={`ct-${k}`} name={k} value={formState[k]} onChange={set(k)} aria-label={label} className={inputClass} {...more} />{k === 'email' && <AppleRelayNote inputId="ct-email" className="mt-1 text-xs text-mid" />}</div>
  )

  return (
    <Section id="contact" tone={extended ? 'white' : 'cream'}>
      <div className="grid grid-cols-1 gap-9 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)] lg:gap-14" data-noabar="">
        <div>
          <SectionHead tag={C.tag} title={C.title} lead={C.lead} />
          <div className="rv mt-6 rounded-2xl border border-black/10 bg-white p-5">
            <h3 className="font-display font-bold text-black">{C.expectTitle}</h3>
            <ul className="mt-3 space-y-2.5">{C.expect.map((item) => <li key={item} className="flex gap-3 text-[0.9375rem] text-black/80"><Icon name="check" className="mt-0.5 h-5 w-5 shrink-0 text-brand-dark" />{item}</li>)}</ul>
          </div>
          <ul className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-1">
            {contactDetails.map((d) => {
              const inner = <><IconTile name={d.icon} /><span className="min-w-0"><span className="block text-xs font-semibold uppercase tracking-wide text-mid">{d.label}</span><span className="block font-semibold text-black [overflow-wrap:anywhere]">{d.value}</span></span></>
              const cls = 'flex items-center gap-4 rounded-2xl border border-black/10 bg-white p-3.5'
              return <li key={d.label}>{d.href ? <a href={d.href} className={`${cls} transition-colors hover:border-brand-dark`}>{inner}</a> : <div className={cls}>{inner}</div>}</li>
            })}
          </ul>
        </div>

        {isSuccess ? (
          <SentNotice className="flex h-fit flex-col items-center rounded-3xl border border-black/10 bg-white p-8 text-center sm:p-12">
            <span className="success-pop flex h-16 w-16 items-center justify-center rounded-full bg-emerald-700 text-white"><Icon name="check" className="h-8 w-8" /></span>
            <h3 className="mt-5 font-display text-2xl font-extrabold text-black">Message Received</h3>
            <p className="mt-2 text-mid">We&apos;ll be in touch within 1 business day.</p>
            <Link href="/areas" className={`${btn} mt-6`}>See the open runs<Arrow /></Link>
          </SentNotice>
        ) : (
          <form onSubmit={handleSubmit} noValidate className="relative h-fit space-y-4 rounded-3xl border border-black/10 bg-white p-5 shadow-[0_30px_60px_-45px_rgb(0_0_0/0.5)] sm:p-8">
            <CaptureForm form="contact" />
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">{text('name', 'Name', { required: true, autoComplete: 'name' })}{text('businessName', 'Business Name', { required: true, autoComplete: 'organization' })}</div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">{text('email', 'Email', { required: true, type: 'email', autoComplete: 'email' })}{text('phone', 'Phone', { type: 'tel', autoComplete: 'tel' })}</div>
            <div><label htmlFor="ct-service" className="mb-1.5 block text-sm font-semibold text-black">Service Needed</label>
              <select id="ct-service" required value={formState.service} onChange={set('service')} className={inputClass}><option value="">Choose one</option>{serviceOptions.map((opt) => <option key={opt} value={opt}>{opt}</option>)}</select></div>
            <div><label htmlFor="ct-message" className="mb-1.5 block text-sm font-semibold text-black">Message (optional)</label><textarea id="ct-message" rows={4} value={formState.message} onChange={set('message')} className={inputClass} /></div>
            <Trap value={trap} onChange={setTrap} />
            <Consent id="contact-consent" checked={consent} onChange={setConsent} />
            <Turnstile onToken={setToken} />
            {error && <p role="alert" className="text-sm font-semibold text-red-700">{error}</p>}
            <button type="submit" disabled={isSubmitting} aria-busy={isSubmitting} title={isSubmitting ? 'One moment: this is still working.' : undefined} className={`${btn} w-full disabled:opacity-60`}>{isSubmitting ? 'Sending your message' : 'Request a Campaign'}{!isSubmitting && <Arrow />}</button>
            <p className="text-center text-sm text-mid">Know your area already? <Link href="/request" className="font-semibold text-brand-dark underline underline-offset-4">Request a slot</Link> and see the price first.</p>
          </form>
        )}
      </div>
    </Section>
  )
}
