'use client'

import { useState } from 'react'
import { useFadeUp } from '@/hooks/useFadeUp'

const serviceOptions = [
  'Door Hanger Printing + Distribution',
  'Printing Only',
  'Distribution Only',
  'Campaign Landing Page',
  'Not Sure — Need Advice',
]

const contactDetails = [
  { icon: '📧', label: 'Email', value: 'hello@adrunners.ca' },
  { icon: '🌐', label: 'Website', value: 'adrunners.ca' },
  { icon: '📍', label: 'Service Area', value: 'Greater Toronto Area' },
]

interface ContactFormProps {
  extended?: boolean
}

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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setIsSubmitting(true)
    setError('')

    try {
      const res = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(formState),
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
            <span className="text-sm font-medium uppercase tracking-wide text-mid">
              Get In Touch
            </span>
            <h2 className="mt-2 font-display text-3xl font-extrabold text-black sm:text-4xl">
              Ready to Run a Campaign?
            </h2>
            <div className="mt-4 h-[3px] w-12 bg-orange" />
            <p className="mt-6 leading-relaxed text-mid">
              Tell us about your business and the neighbourhoods you want to
              reach. We&apos;ll follow up with availability, campaign options,
              and pricing.
            </p>

            {extended && (
              <div className="mt-8 space-y-3 rounded-lg border border-border bg-cream p-6">
                <h3 className="font-display font-bold text-black">
                  What to expect:
                </h3>
                <ul className="space-y-2 text-sm text-mid">
                  <li className="flex items-start gap-2">
                    <span className="text-orange">✓</span>
                    We&apos;ll reply within 1 business day
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="text-orange">✓</span>
                    We&apos;ll confirm area availability and pricing
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="text-orange">✓</span>
                    No commitment required to get a quote
                  </li>
                </ul>
              </div>
            )}

            {/* Contact details */}
            <div className="mt-8 space-y-3">
              {contactDetails.map((detail) => (
                <div
                  key={detail.label}
                  className="flex items-center gap-3 rounded-lg bg-cream p-4"
                >
                  <span className="text-xl">{detail.icon}</span>
                  <div>
                    <span className="text-xs text-mid">{detail.label}</span>
                    <p className="font-medium text-black">{detail.value}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Right - Form */}
          <div>
            {isSuccess ? (
              <div className="flex flex-col items-center justify-center rounded-xl border border-border bg-cream p-12 text-center">
                <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-green-100 text-3xl">
                  ✓
                </div>
                <h3 className="font-display text-xl font-bold text-black">
                  Message Received
                </h3>
                <p className="mt-2 text-mid">
                  We&apos;ll be in touch within 1 business day.
                </p>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-5">
                <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                  <input
                    type="text"
                    placeholder="Name"
                    required
                    value={formState.name}
                    onChange={(e) =>
                      setFormState({ ...formState, name: e.target.value })
                    }
                    className="w-full rounded-md border-[1.5px] border-border px-4 py-3 text-sm transition-colors focus:border-orange focus:outline-none"
                  />
                  <input
                    type="text"
                    placeholder="Business Name"
                    required
                    value={formState.businessName}
                    onChange={(e) =>
                      setFormState({ ...formState, businessName: e.target.value })
                    }
                    className="w-full rounded-md border-[1.5px] border-border px-4 py-3 text-sm transition-colors focus:border-orange focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                  <input
                    type="email"
                    placeholder="Email"
                    required
                    value={formState.email}
                    onChange={(e) =>
                      setFormState({ ...formState, email: e.target.value })
                    }
                    className="w-full rounded-md border-[1.5px] border-border px-4 py-3 text-sm transition-colors focus:border-orange focus:outline-none"
                  />
                  <input
                    type="tel"
                    placeholder="Phone"
                    value={formState.phone}
                    onChange={(e) =>
                      setFormState({ ...formState, phone: e.target.value })
                    }
                    className="w-full rounded-md border-[1.5px] border-border px-4 py-3 text-sm transition-colors focus:border-orange focus:outline-none"
                  />
                </div>

                <select
                  required
                  value={formState.service}
                  onChange={(e) =>
                    setFormState({ ...formState, service: e.target.value })
                  }
                  className="w-full rounded-md border-[1.5px] border-border px-4 py-3 text-sm text-black transition-colors focus:border-orange focus:outline-none"
                >
                  <option value="">Service Needed</option>
                  {serviceOptions.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>

                <textarea
                  placeholder="Message (optional)"
                  rows={4}
                  value={formState.message}
                  onChange={(e) =>
                    setFormState({ ...formState, message: e.target.value })
                  }
                  className="w-full rounded-md border-[1.5px] border-border px-4 py-3 text-sm transition-colors focus:border-orange focus:outline-none"
                />

                {error && (
                  <p className="text-sm text-red-600">{error}</p>
                )}

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="flex w-full items-center justify-center gap-2 rounded-lg bg-orange px-6 py-4 font-semibold text-white transition-colors hover:bg-orange-dark disabled:opacity-50"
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
