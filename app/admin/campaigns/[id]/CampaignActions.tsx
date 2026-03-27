'use client'

import { useState } from 'react'

const STATUSES = ['received', 'artwork_review', 'printing', 'distributing', 'complete', 'cancelled']
const ARTWORK_STATUSES = ['pending', 'uploaded', 'approved', 'rejected']

export default function CampaignActions({ campaign }: { campaign: Record<string, unknown> }) {
  const [status, setStatus] = useState(campaign.status as string)
  const [artworkStatus, setArtworkStatus] = useState(campaign.artwork_status as string)
  const [notes, setNotes] = useState((campaign.notes as string) ?? '')
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)

  const save = async () => {
    setSaving(true)
    await fetch(`/api/admin/campaigns/${campaign.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status, artwork_status: artworkStatus, notes }),
    })
    setSaving(false)
    setSaved(true)
    setTimeout(() => setSaved(false), 2000)
  }

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-border bg-white p-6">
        <h2 className="mb-4 font-display text-base font-bold text-black">Actions</h2>

        <div className="space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-mid">Campaign Status</label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              className="w-full rounded-lg border border-border bg-cream px-3 py-2 text-sm focus:border-orange focus:outline-none"
            >
              {STATUSES.map((s) => (
                <option key={s} value={s}>{s.replace('_', ' ')}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-mid">Artwork Status</label>
            <select
              value={artworkStatus}
              onChange={(e) => setArtworkStatus(e.target.value)}
              className="w-full rounded-lg border border-border bg-cream px-3 py-2 text-sm focus:border-orange focus:outline-none"
            >
              {ARTWORK_STATUSES.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-mid">Internal Notes</label>
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={3}
              className="w-full rounded-lg border border-border bg-cream px-3 py-2 text-sm focus:border-orange focus:outline-none"
              placeholder="Add internal notes..."
            />
          </div>

          <button
            onClick={save}
            disabled={saving}
            className="w-full rounded-lg bg-black px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-orange disabled:opacity-50"
          >
            {saved ? 'Saved!' : saving ? 'Saving...' : 'Save Changes'}
          </button>
        </div>
      </div>
    </div>
  )
}
