'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'

type Zone = { id: string; name: string }
type Bundle = { id: string; name: string; description: string | null; price_cad: number; stripe_price_id: string | null }

const FORMATS = ['door_hanger', 'flyer', 'postcard']
const FORMAT_LABELS: Record<string, string> = { door_hanger: 'Door Hanger', flyer: 'Flyer', postcard: 'Postcard' }

export default function OrderForm({
  zones, bundles, prefill,
}: {
  zones: Zone[]
  bundles: Bundle[]
  prefill: { zone_id?: string; format?: string; side?: string; slot_size?: string }
}) {
  const router = useRouter()
  const [type, setType] = useState<'printing' | 'distribution' | 'bundle'>('printing')
  const [format, setFormat] = useState(prefill.format ?? 'door_hanger')
  const [selectedZones, setSelectedZones] = useState<string[]>(prefill.zone_id ? [prefill.zone_id] : [])
  const [quantity, setQuantity] = useState(2500)
  const [artworkFile, setArtworkFile] = useState<File | null>(null)
  const [artworkLater, setArtworkLater] = useState(false)
  const [selectedBundle, setSelectedBundle] = useState<string>('')
  const [businessName, setBusinessName] = useState('')
  const [notes, setNotes] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  const toggleZone = (id: string) => {
    setSelectedZones((prev) =>
      prev.includes(id) ? prev.filter((z) => z !== id) : [...prev, id]
    )
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    setSubmitting(true)

    try {
      if (type === 'bundle' && selectedBundle) {
        // Redirect to Stripe Checkout for bundle
        const res = await fetch('/api/checkout/bundle', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ bundle_id: selectedBundle }),
        })
        const data = await res.json()
        if (!res.ok) { setError(data.error); return }
        window.location.href = data.url
        return
      }

      // Standard order: upload artwork first if provided
      let artworkUrl: string | undefined

      const payload: Record<string, unknown> = {
        campaign_type: type,
        format,
        quantity,
        notes: notes || null,
        zones: selectedZones.map((id) => ({
          zone_id: id,
          zone_name: zones.find((z) => z.id === id)?.name ?? id,
        })),
      }

      const res = await fetch('/api/account/campaigns', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const campaign = await res.json()
      if (!res.ok) { setError(campaign.error); return }

      // Upload artwork if provided
      if (artworkFile && !artworkLater) {
        const fd = new FormData()
        fd.append('file', artworkFile)
        fd.append('campaign_id', campaign.id)
        await fetch('/api/account/artwork', { method: 'POST', body: fd })
      }

      router.push(`/account/campaigns/${campaign.id}?ordered=1`)
    } catch {
      setError('Something went wrong. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {error && <div className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-600">{error}</div>}

      {/* Campaign type */}
      <div className="rounded-xl border border-border bg-white p-6">
        <h2 className="mb-4 font-display text-base font-bold text-black">Campaign Type</h2>
        <div className="flex flex-wrap gap-2">
          {(['printing', 'distribution', 'bundle'] as const).map((t) => (
            <button key={t} type="button" onClick={() => setType(t)}
              className={`rounded-lg border-2 px-4 py-2 text-sm font-semibold capitalize transition ${
                type === t ? 'border-orange bg-orange-light text-orange' : 'border-border text-mid hover:border-black/30'
              }`}>
              {t}
            </button>
          ))}
        </div>
      </div>

      {type === 'bundle' ? (
        <div className="rounded-xl border border-border bg-white p-6">
          <h2 className="mb-4 font-display text-base font-bold text-black">Select Bundle</h2>
          {bundles.length === 0 && <p className="text-sm text-mid">No bundles available.</p>}
          <div className="grid gap-3 sm:grid-cols-2">
            {bundles.map((b) => (
              <button key={b.id} type="button" onClick={() => setSelectedBundle(b.id)}
                className={`rounded-xl border-2 p-5 text-left transition ${
                  selectedBundle === b.id ? 'border-orange bg-orange-light' : 'border-border bg-cream hover:border-black/20'
                }`}>
                <p className="font-semibold text-black">{b.name}</p>
                {b.description && <p className="mt-1 text-xs text-mid">{b.description}</p>}
                <p className="mt-3 font-display text-xl font-extrabold text-black">
                  <span className="text-orange">$</span>{Number(b.price_cad).toLocaleString()}
                </p>
              </button>
            ))}
          </div>
        </div>
      ) : (
        <>
          {/* Format */}
          <div className="rounded-xl border border-border bg-white p-6">
            <h2 className="mb-4 font-display text-base font-bold text-black">Format</h2>
            <div className="flex flex-wrap gap-2">
              {FORMATS.map((f) => (
                <button key={f} type="button" onClick={() => setFormat(f)}
                  className={`rounded-lg border-2 px-4 py-2 text-sm font-semibold transition ${
                    format === f ? 'border-orange bg-orange-light text-orange' : 'border-border text-mid hover:border-black/30'
                  }`}>
                  {FORMAT_LABELS[f]}
                </button>
              ))}
            </div>
          </div>

          {/* Zones */}
          <div className="rounded-xl border border-border bg-white p-6">
            <h2 className="mb-4 font-display text-base font-bold text-black">Zones</h2>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {zones.map((z) => (
                <button key={z.id} type="button" onClick={() => toggleZone(z.id)}
                  className={`rounded-lg border-2 px-3 py-2 text-sm font-medium text-left transition ${
                    selectedZones.includes(z.id) ? 'border-orange bg-orange-light text-orange' : 'border-border text-mid hover:border-black/30'
                  }`}>
                  {z.name}
                </button>
              ))}
            </div>
          </div>

          {/* Quantity */}
          <div className="rounded-xl border border-border bg-white p-6">
            <h2 className="mb-1 font-display text-base font-bold text-black">
              Quantity: <span className="text-orange">{quantity.toLocaleString()}</span>
            </h2>
            <input type="range" min={500} max={25000} step={500} value={quantity}
              onChange={(e) => setQuantity(Number(e.target.value))}
              className="mt-4 w-full" />
            <div className="mt-1 flex justify-between text-xs text-mid">
              <span>500</span><span>25,000</span>
            </div>
          </div>

          {/* Artwork */}
          <div className="rounded-xl border border-border bg-white p-6">
            <h2 className="mb-4 font-display text-base font-bold text-black">Artwork</h2>
            <label className="mb-3 flex cursor-pointer items-center gap-2">
              <input type="checkbox" checked={artworkLater} onChange={(e) => setArtworkLater(e.target.checked)} />
              <span className="text-sm text-mid">I&apos;ll upload artwork later</span>
            </label>
            {!artworkLater && (
              <input type="file" accept="image/*,.pdf,.ai,.eps,.psd"
                onChange={(e) => setArtworkFile(e.target.files?.[0] ?? null)}
                className="text-sm text-mid" />
            )}
          </div>
        </>
      )}

      {/* Notes */}
      <div className="rounded-xl border border-border bg-white p-6">
        <h2 className="mb-3 font-display text-base font-bold text-black">Additional Notes</h2>
        <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={3}
          placeholder="Any special instructions or questions..."
          className="w-full rounded-lg border border-border bg-cream px-3 py-2.5 text-sm focus:border-orange focus:outline-none" />
      </div>

      <button type="submit" disabled={submitting || (type === 'bundle' && !selectedBundle) || (type !== 'bundle' && selectedZones.length === 0)}
        className="w-full rounded-xl bg-black px-6 py-4 font-semibold text-white transition hover:bg-orange disabled:opacity-50">
        {submitting ? 'Submitting...' : type === 'bundle' ? 'Proceed to Checkout' : 'Submit Order'}
      </button>
    </form>
  )
}
