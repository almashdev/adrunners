'use client'

import { Honeypot } from '@/components/honeypot'
import { HONEYPOT_FIELD, honeypotValue } from '@/lib/honeypot'
import { useState } from 'react'
import { X } from 'lucide-react'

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
  const [formState, setFormState] = useState({
    name: '',
    businessName: '',
    email: '',
    phone: '',
  })
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [isSuccess, setIsSuccess] = useState(false)
  const [error, setError] = useState('')

  if (!open) return null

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
          form: 'estimate',
          name: formState.name,
          email: formState.email,
          phone: formState.phone,
          inquiry: `Estimate inquiry - ${config.tab}`,
          form_data: {
            businessName: formState.businessName,
            ...config,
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

  const handleClose = () => {
    if (isSuccess) {
      setIsSuccess(false)
      setFormState({ name: '', businessName: '', email: '', phone: '' })
    }
    onClose()
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-6 backdrop-blur-sm"
      onClick={handleClose}
    >
      <div
        className="relative max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-8 lg:p-10"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Close button */}
        <button
          onClick={handleClose}
          className="absolute right-4 top-4 flex h-8 w-8 items-center justify-center rounded-full bg-cream text-black transition-colors hover:bg-border"
          aria-label="Close modal"
        >
          <X className="h-4 w-4" />
        </button>

        {isSuccess ? (
          <div className="flex flex-col items-center py-8 text-center">
            <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-green-100 text-3xl">
              ✅
            </div>
            <h3 className="font-display text-xl font-bold text-black">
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
            <h3 className="font-display text-xl font-bold text-black">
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
                    value={config.printQuantity.toLocaleString()}
                  />
                )}
                {config.areas && config.areas.length > 0 && (
                  <ConfigRow label="Areas" value={config.areas.join(', ')} />
                )}
                {config.distQuantity && (
                  <ConfigRow
                    label="Distribution Quantity"
                    value={config.distQuantity.toLocaleString()}
                  />
                )}
                {config.frequency && (
                  <ConfigRow label="Frequency" value={config.frequency} />
                )}
                <div className="mt-3 border-t border-border pt-3">
                  <ConfigRow
                    label="Estimated Total"
                    value={`$${config.total.toLocaleString()}`}
                    bold
                  />
                </div>
              </div>
            </div>

            {/* Form */}
            <form onSubmit={handleSubmit} className="mt-6 space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <input
                  type="text"
                  placeholder="Name"
                  required
                  value={formState.name}
                  onChange={(e) =>
                    setFormState({ ...formState, name: e.target.value })
                  }
                  className="w-full rounded-xl border-[1.5px] border-border bg-white px-4 py-3 text-sm font-medium text-black placeholder:text-mid/70 transition-all duration-150 focus:border-orange focus:outline-none focus:ring-2 focus:ring-orange/15 hover:border-mid/60"
                />
                <input
                  type="text"
                  placeholder="Business Name"
                  required
                  value={formState.businessName}
                  onChange={(e) =>
                    setFormState({ ...formState, businessName: e.target.value })
                  }
                  className="w-full rounded-xl border-[1.5px] border-border bg-white px-4 py-3 text-sm font-medium text-black placeholder:text-mid/70 transition-all duration-150 focus:border-orange focus:outline-none focus:ring-2 focus:ring-orange/15 hover:border-mid/60"
                />
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <input
                  type="email"
                  placeholder="Email"
                  required
                  value={formState.email}
                  onChange={(e) =>
                    setFormState({ ...formState, email: e.target.value })
                  }
                  className="w-full rounded-xl border-[1.5px] border-border bg-white px-4 py-3 text-sm font-medium text-black placeholder:text-mid/70 transition-all duration-150 focus:border-orange focus:outline-none focus:ring-2 focus:ring-orange/15 hover:border-mid/60"
                />
                <input
                  type="tel"
                  placeholder="Phone"
                  value={formState.phone}
                  onChange={(e) =>
                    setFormState({ ...formState, phone: e.target.value })
                  }
                  className="w-full rounded-xl border-[1.5px] border-border bg-white px-4 py-3 text-sm font-medium text-black placeholder:text-mid/70 transition-all duration-150 focus:border-orange focus:outline-none focus:ring-2 focus:ring-orange/15 hover:border-mid/60"
                />
              </div>

              {error && <p className="text-sm text-red-600">{error}</p>}

              <button
                type="submit"
                disabled={isSubmitting}
                className="btn-shimmer flex w-full items-center justify-center gap-2 rounded-xl bg-orange px-6 py-4 font-semibold text-white transition-all duration-200 hover:bg-orange-dark hover:shadow-lg hover:shadow-orange/25 hover:-translate-y-0.5 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:translate-y-0"
              >
                {isSubmitting ? 'Submitting...' : 'Submit Inquiry'}
              </button>
            <Honeypot />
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
      <span className={bold ? 'font-bold text-orange' : 'text-black'}>{value}</span>
    </div>
  )
}
