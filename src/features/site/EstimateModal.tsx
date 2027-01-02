'use client'

import { AppleRelayNote } from '@almash/kit/forms/relay-note';
import { useEffect, useState } from 'react'
import { useKept } from '@almash/kit/forms/keep'
import { useSite } from '@/features/site/SiteContext'
import { CaptureForm } from '@almash/kit/leads/capture'
import { X } from 'lucide-react'
import { Icon } from './icons'
import { Consent, sendLead, Trap, Turnstile } from './forms'

interface EstimateConfig {
  tab: string
  size?: string
  color?: string
  sides?: string
  paper?: string
  printQuantity?: number
  areas?: string[]
  distQuantity?: number
  frequency?: string
  printPrice: number
  distPrice: number
  bundleDiscount: number
  total: number
}

interface EstimateModalProps {
  open: boolean
  onClose: () => void
  config: EstimateConfig
}

export function EstimateModal({ open, onClose, config }: EstimateModalProps) {
  const { me } = useSite()
  const [formState, setFormState, forget] = useKept('estimate', {
    name: me.name,
    businessName: me.business,
    email: me.email,
    phone: me.phone,
  })
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [isSuccess, setIsSuccess] = useState(false)
  const [error, setError] = useState('')
  const [trap, setTrap] = useState('')
  const [consent, setConsent] = useState(false)
  const [token, setToken] = useState('')
  const [number, setNumber] = useState('')

  // Escape closes it, as on every other pop-up
  useEffect(() => {
    if (!open) return
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [open, onClose])

  if (!open) return null

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    const missing = [!formState.name.trim() && 'your name', !formState.businessName.trim() && 'your business name', !/^\S+@\S+\.\S+$/.test(formState.email.trim()) && 'a valid email address'].filter(Boolean)
    if (missing.length) return setError(`Still needed: ${missing.join(', ')}.`)
    setIsSubmitting(true)
    setError('')

    const { printPrice: _p, distPrice: _d, bundleDiscount: _b, total: _t, ...choices } = config
    const sent = await sendLead({
      kind: 'estimate', name: formState.name, business_name: formState.businessName, email: formState.email, phone: formState.phone,
      config: choices, consent_marketing: consent, website: trap, turnstile: token,
    })
    if (sent.ok) { forget(); setNumber(sent.number ?? ''); setIsSuccess(true) } else setError(sent.message ?? '')
    setIsSubmitting(false)
  }

  const handleClose = () => {
    if (isSuccess) {
      setIsSuccess(false)
      setFormState({ name: me.name, businessName: me.business, email: me.email, phone: me.phone })
    }
    onClose()
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-3 backdrop-blur-sm sm:p-6" data-ak-modal=""
      onClick={handleClose}
    >
      <div
        role="dialog" aria-modal="true" aria-labelledby="estimate-h"
        className="relative max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-3xl bg-white p-5 sm:p-8"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Close button */}
        <button
          onClick={handleClose}
          className="absolute right-4 top-4 flex h-11 w-11 items-center justify-center rounded-full bg-cream text-black transition-colors hover:bg-border"
          aria-label="Close modal"
        >
          <X className="h-4 w-4" />
        </button>

        {isSuccess ? (
          <div className="flex flex-col items-center py-8 text-center">
            <span className="success-pop mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-emerald-700 text-white"><Icon name="check" className="h-8 w-8" /></span>
            <h3 id="estimate-h" className="font-display text-xl font-bold text-black">
              Inquiry Sent!
            </h3>
            <p className="mt-2 text-mid">
              We&apos;ve received your estimate and will be in touch within 1
              business day with confirmed pricing and availability for your area.
            </p>
            <button
              onClick={handleClose}
              className="mt-6 rounded-lg bg-black px-6 py-3 font-semibold text-white transition-colors hover:bg-black/80"
            >
              Close
            </button>
          </div>
        ) : (
          <>
            <h3 id="estimate-h" className="pr-12 font-display text-xl font-bold text-black">
              Submit Your Estimate as an Inquiry
            </h3>
            <p className="mt-2 text-sm text-mid">
              We&apos;ll review your campaign configuration and follow up with
              confirmed pricing and availability.
            </p>

            {/* Config summary */}
            <div className="mt-6 rounded-lg bg-cream p-5">
              <div className="space-y-2 text-sm">
                <ConfigRow label="Service Type" value={config.tab} />
                {config.size && <ConfigRow label="Size" value={config.size} />}
                {config.color && <ConfigRow label="Colour" value={config.color} />}
                {config.sides && <ConfigRow label="Sides" value={config.sides} />}
                {config.paper && <ConfigRow label="Paper" value={config.paper} />}
                {config.printQuantity && (
                  <ConfigRow
                    label="Print Quantity"
                    value={config.printQuantity.toLocaleString('en-CA')}
                  />
                )}
                {config.areas && config.areas.length > 0 && (
                  <ConfigRow label="Areas" value={config.areas.join(', ')} />
                )}
                {config.distQuantity && (
                  <ConfigRow
                    label="Distribution Quantity"
                    value={config.distQuantity.toLocaleString('en-CA')}
                  />
                )}
                {config.frequency && (
                  <ConfigRow label="Frequency" value={config.frequency} />
                )}
                <div className="mt-3 border-t border-border pt-3">
                  <ConfigRow
                    label="Estimated Total"
                    value={`$${config.total.toLocaleString('en-CA')}`}
                    bold
                  />
                </div>
              </div>
            </div>

            {/* Form */}
            <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-4">
              <CaptureForm form="estimate" />
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <input
                  type="text"
                  name="name"
                  placeholder="Name"
                  aria-label="Name"
                  required
                  value={formState.name}
                  onChange={(e) =>
                    setFormState({ ...formState, name: e.target.value })
                  }
                  className="w-full rounded-xl border-[1.5px] border-border bg-white px-4 py-3 text-base font-medium text-black placeholder:text-mid/70 transition-all duration-150 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/15 hover:border-mid/60"
                />
                <input
                  type="text"
                  placeholder="Business Name"
                  aria-label="Business Name"
                  required
                  value={formState.businessName}
                  onChange={(e) =>
                    setFormState({ ...formState, businessName: e.target.value })
                  }
                  className="w-full rounded-xl border-[1.5px] border-border bg-white px-4 py-3 text-base font-medium text-black placeholder:text-mid/70 transition-all duration-150 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/15 hover:border-mid/60"
                />
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <input id="rl-estimate"
                  name="email"
                  type="email"
                  placeholder="Email"
                  aria-label="Email"
                  required
                  value={formState.email}
                  onChange={(e) =>
                    setFormState({ ...formState, email: e.target.value })
                  }
                  className="w-full rounded-xl border-[1.5px] border-border bg-white px-4 py-3 text-base font-medium text-black placeholder:text-mid/70 transition-all duration-150 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/15 hover:border-mid/60"
                /><AppleRelayNote inputId="rl-estimate" className="text-xs text-gray-600" />
                <input
                  type="tel"
                  name="phone"
                  placeholder="Phone"
                  aria-label="Phone"
                  value={formState.phone}
                  onChange={(e) =>
                    setFormState({ ...formState, phone: e.target.value })
                  }
                  className="w-full rounded-xl border-[1.5px] border-border bg-white px-4 py-3 text-base font-medium text-black placeholder:text-mid/70 transition-all duration-150 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/15 hover:border-mid/60"
                />
              </div>

              <Trap value={trap} onChange={setTrap} />
              <Consent id="estimate-consent" checked={consent} onChange={setConsent} />
              <Turnstile onToken={setToken} />
              {error && <p role="alert" className="text-sm text-red-600">{error}</p>}

              <button
                type="submit"
                disabled={isSubmitting} title={isSubmitting ? 'One moment: this is still working.' : undefined}
                className="btn btn--primary btn-shimmer flex w-full items-center justify-center gap-2 rounded-xl bg-brand-dark px-6 py-4 font-semibold text-white transition-all duration-200 hover:bg-brand-deep hover:shadow-lg hover:shadow-brand/25 hover:-translate-y-0.5 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:translate-y-0"
              >
                {isSubmitting ? 'Submitting...' : 'Submit Inquiry'}
              </button>
            </form>
          </>
        )}
      </div>
    </div>
  )
}

function ConfigRow({
  label,
  value,
  bold = false,
}: {
  label: string
  value: string
  bold?: boolean
}) {
  return (
    <div className="flex justify-between">
      <span className="text-mid">{label}</span>
      <span className={bold ? 'font-bold text-brand-dark' : 'text-black'}>{value}</span>
    </div>
  )
}
