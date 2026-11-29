'use client'

import { Honeypot } from '@/components/honeypot'
import { HONEYPOT_FIELD, honeypotValue } from '@/lib/honeypot'
import { useState } from 'react'
import { useFadeUp } from '@/hooks/useFadeUp'

const serviceOptions = [
  'Door Hanger Printing + Distribution',
  'Printing Only',
  'Distribution Only',
  'Campaign Landing Page',
  'Not Sure - Need Advice',
]

const contactDetails = [
  { icon: '📞', label: 'Phone', value: '+1 (647) 575-3377', href: 'tel:+16475753377' },
  { icon: '💬', label: 'WhatsApp', value: '+1 (647) 575-3377', href: 'https://wa.me/16475753377' },
  { icon: '📧', label: 'Email', value: 'sales@adrunners.ca', href: 'mailto:sales@adrunners.ca' },
  { icon: '📍', label: 'Service Area', value: 'Greater Toronto Area', href: null },
]

interface ContactFormProps {
  extended?: boolean
}

const inputClass =
  'w-full rounded-xl border-[1.5px] border-border bg-white px-4 py-3 text-sm font-medium text-black placeholder:text-mid/70 transition-all duration-150 focus:border-orange focus:outline-none focus:ring-2 focus:ring-orange/15 hover:border-mid/60'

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

  const headerRef = useFadeUp()
  const formRef = useFadeUp()

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    const form = e.currentTarget as HTMLFormElement
    setIsSubmitting(true)
    setError('')

    try {
      const res = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          [HONEYPOT_FIELD]: honeypotValue(form),
          form: 'campaign_inquiry',
          name: formState.name,
          email: formState.email,
          phone: formState.phone,
          inquiry: formState.message,
          form_data: {
            businessName: formState.businessName,
            service: formState.service,
          },
        }),
      })

      if (!res.ok) {
        const data = await res.json()
        throw new Error(data.error || 'Something went wrong')
      }

      setIsSuccess(true)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong')
    } finally {
      setIsSubmitting(false)
    }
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
            <div className="mt-4 h-[3px] w-12 rounded-full bg-orange" />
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
                      <span className="text-orange font-bold">✓</span>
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
                    required
                    value={formState.name}
                    onChange={(e) => setFormState({ ...formState, name: e.target.value })}
                    className={inputClass}
                  />
                  <input
                    type="text"
                    placeholder="Business Name"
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
                    required
                    value={formState.email}
                    onChange={(e) => setFormState({ ...formState, email: e.target.value })}
                    className={inputClass}
                  />
                  <input
                    type="tel"
                    placeholder="Phone"
                    value={formState.phone}
                    onChange={(e) => setFormState({ ...formState, phone: e.target.value })}
                    className={inputClass}
                  />
                </div>

                <select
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
                  rows={4}
                  value={formState.message}
                  onChange={(e) => setFormState({ ...formState, message: e.target.value })}
                  className={`${inputClass} resize-none`}
                />

                {error && <p className="text-sm text-red-600">{error}</p>}

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="btn-shimmer flex w-full items-center justify-center gap-2 rounded-xl bg-orange px-6 py-4
                    font-semibold text-white transition-all duration-200 hover:bg-orange-dark
                    hover:shadow-lg hover:shadow-orange/25 hover:-translate-y-0.5
                    disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:translate-y-0"
                >
                  {isSubmitting ? 'Sending...' : 'Request a Campaign'}
                  {!isSubmitting && <span aria-hidden="true">→</span>}
                </button>
              <Honeypot />
</form>
            )}
          </div>
        </div>
      </div>
    </section>
  )
}
