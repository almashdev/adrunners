'use client'

import { useState } from 'react'

export default function ArtworkUpload({ campaignId }: { campaignId: string }) {
  const [file, setFile] = useState<File | null>(null)
  const [uploading, setUploading] = useState(false)
  const [done, setDone] = useState(false)
  const [error, setError] = useState('')

  const upload = async () => {
    if (!file) return
    setUploading(true)
    setError('')
    try {
      const fd = new FormData()
      fd.append('file', file)
      fd.append('campaign_id', campaignId)
      const res = await fetch('/api/account/artwork', { method: 'POST', body: fd })
      if (!res.ok) {
        const data = await res.json()
        setError(data.error ?? 'Upload failed')
        return
      }
      setDone(true)
    } catch {
      setError('Upload failed. Please try again.')
    } finally {
      setUploading(false)
    }
  }

  if (done) {
    return (
      <div className="rounded-lg bg-green-50 px-4 py-3 text-sm text-green-700">
        Artwork uploaded successfully. We&apos;ll review it shortly.
      </div>
    )
  }

  return (
    <div className="space-y-3">
      {error && <div className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-600">{error}</div>}
      <input
        type="file"
        accept="image/*,.pdf,.ai,.eps,.psd"
        onChange={(e) => setFile(e.target.files?.[0] ?? null)}
        className="text-sm text-mid"
      />
      <button
        onClick={upload}
        disabled={uploading || !file}
        className="rounded-lg bg-black px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-orange disabled:opacity-50"
      >
        {uploading ? 'Uploading...' : 'Upload Artwork'}
      </button>
      <p className="text-xs text-mid">Accepted: PNG, JPG, PDF, AI, EPS, PSD. Max 50MB.</p>
    </div>
  )
}
