'use client'

import { useState } from 'react'
import { useFadeUp } from '@/features/site/hooks/useFadeUp'
import { phoneDigits, setting } from '@/lib/site-types'
import { Consent, sendLead, Trap, Turnstile } from './forms'
import { useSite } from './SiteContext'

const serviceOptions = [
  'Door Hanger Printing + Distribution',
  'Printing Only',
  'Distribution Only',
  'Campaign Landing Page',
  'Not Sure - Need Advice',
]

interface ContactFormProps {
  extended?: boolean
}

const inputClass =
  'w-full rounded-xl border-[1.5px] border-border bg-white px-4 py-3 text-sm font-medium text-black placeholder:text-mid/70 transition-all duration-150 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/15 hover:border-mid/60'

export function ContactForm({ extended = false }: ContactFormProps) {
  const [formState, setFormState] = useState({
    name: '',
    businessName: '',
    email: '',
    phone: '',
    service: '',
    message: '',
  })
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [isSuccess, setIsSuccess] = useState(false)
  const [error, setError] = useState('')
  const [trap, setTrap] = useState('')
  const [consent, setConsent] = useState(false)
  const [token, setToken] = useState('')
  const { site } = useSite()
  const phone = setting(site, 'phone'), digits = phoneDigits(site), email = setting(site, 'support_email')
  const contactDetails = [
    ...(digits ? [{ icon: '📞', label: 'Phone', value: phone, href: `tel:${digits}` }] : []),
    { icon: '📧', label: 'Email', value: email, href: `mailto:${email}` },
    { icon: '📍', label: 'Service Area', value: 'Greater Toronto Area', href: null as string | null },
  ]

  const headerRef = useFadeUp()
  const formRef = useFadeUp()

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setIsSubmitting(true)
    setError('')

    const sent = await sendLead({
      kind: 'contact', name: formState.name, business_name: formState.businessName, email: formState.email, phone: formState.phone,
      service: formState.service, message: formState.message, consent_marketing: consent, website: trap, turnstile: token,
    })
    if (sent.ok) setIsSuccess(true)
    else setError(sent.message ?? '')
    setIsSubmitting(false)
  }

  return (
    <section id="contact" className="bg-white py-20 lg:py-28">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-16 lg:grid-cols-2">
          {/* Left */}
          <div ref={headerRef} className="fade-up">
            <span className="section-tag">Get In Touch</span>
            <h2 className="mt-3 font-display text-3xl font-extrabold tracking-tight text-black sm:text-4xl">
              Ready to Run a Campaign?
            </h2>
            <div className="mt-4 h-[3px] w-12 rounded-full bg-brand" />
            <p className="mt-6 leading-relaxed text-mid">
              Tell us about your business and the neighbourhoods you want to
              reach. We&apos;ll follow up with availability, campaign options,
              and pricing.
            </p>

            {extended && (
              <div className="mt-8 space-y-3 rounded-2xl border border-border bg-cream p-6">
                <h3 className="font-display font-bold text-black">
                  What to expect:
                </h3>
                <ul className="space-y-2.5 text-sm text-mid">
                  {[
                    "We'll reply within 1 business day",
                    "We'll confirm area availability and pricing",
                    'No commitment required to get a quote',
                  ].map((item) => (
                    <li key={item} className="flex items-start gap-2">
                      <span className="text-brand font-bold">✓</span>
                      {item}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Contact details */}
            <div className="mt-8 space-y-3">
              {contactDetails.map((detail) => {
                const inner = (
                  <>
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-white shadow-sm text-xl">
                      {detail.icon}
                    </div>
                    <div>
                      <span className="text-xs font-semibold uppercase tracking-wide text-mid">{detail.label}</span>
                      <p className="font-semibold text-black">{detail.value}</p>
                    </div>
                  </>
                )
                return detail.href ? (
                  <a
                    key={detail.label}
                    href={detail.href}
                    className="flex items-center gap-3 rounded-xl bg-cream p-4 border border-border/50 transition-colors hover:border-border"
                  >
                    {inner}
                  </a>
                ) : (
                  <div
                    key={detail.label}
                    className="flex items-center gap-3 rounded-xl bg-cream p-4 border border-border/50"
                  >
                    {inner}
                  </div>
                )
              })}
            </div>
          </div>

          {/* Right - Form */}
          <div ref={formRef} className="fade-right">
            {isSuccess ? (
              <div className="flex flex-col items-center justify-center rounded-2xl border border-border bg-cream p-12 text-center">
                <div className="mb-5 flex h-16 w-16 items-center justify-center rounded-full bg-green-100 text-3xl shadow-sm">
                  ✅
                </div>
                <h3 className="font-display text-xl font-bold text-black">
                  Message Received
                </h3>
                <p className="mt-2 text-mid">
                  We&apos;ll be in touch within 1 business day.
                </p>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <input
                    type="text"
                    placeholder="Name"
                    aria-label="Name"
                    required
                    value={formState.name}
                    onChange={(e) => setFormState({ ...formState, name: e.target.value })}
                    className={inputClass}
                  />
                  <input
                    type="text"
                    placeholder="Business Name"
                    aria-label="Business Name"
                    required
                    value={formState.businessName}
                    onChange={(e) => setFormState({ ...formState, businessName: e.target.value })}
                    className={inputClass}
                  />
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <input
                    type="email"
                    placeholder="Email"
                    aria-label="Email"
                    required
                    value={formState.email}
                    onChange={(e) => setFormState({ ...formState, email: e.target.value })}
                    className={inputClass}
                  />
                  <input
                    type="tel"
                    placeholder="Phone"
                    aria-label="Phone"
                    value={formState.phone}
                    onChange={(e) => setFormState({ ...formState, phone: e.target.value })}
                    className={inputClass}
                  />
                </div>

                <select
                  aria-label="Service Needed"
                  required
                  value={formState.service}
                  onChange={(e) => setFormState({ ...formState, service: e.target.value })}
                  className={inputClass}
                >
                  <option value="">Service Needed</option>
                  {serviceOptions.map((opt) => (
                    <option key={opt} value={opt}>{opt}</option>
                  ))}
                </select>

                <textarea
                  placeholder="Message (optional)"
                    aria-label="Message (optional)"
                  rows={4}
                  value={formState.message}
                  onChange={(e) => setFormState({ ...formState, message: e.target.value })}
                  className={`${inputClass} resize-none`}
                />

                <Trap value={trap} onChange={setTrap} />
                <Consent id="contact-consent" checked={consent} onChange={setConsent} />
                <Turnstile onToken={setToken} />
                {error && <p role="alert" className="text-sm text-red-600">{error}</p>}

                <button
                  type="submit"
                  disabled={isSubmitting} title={isSubmitting ? 'One moment: this is still working.' : undefined}
                  className="btn btn--primary btn-shimmer flex w-full items-center justify-center gap-2 rounded-xl bg-brand-dark px-6 py-4
                    font-semibold text-white transition-all duration-200 hover:bg-brand-deep
                    hover:shadow-lg hover:shadow-brand/25 hover:-translate-y-0.5
                    disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:translate-y-0"
                >
                  {isSubmitting ? 'Sending...' : 'Request a Campaign'}
                  {!isSubmitting && <span aria-hidden="true">→</span>}
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    </section>
  )
}
