'use client'

import { useState } from 'react'

type Client = {
  name: string | null
  company_name: string | null
  phone: string | null
} | null

export default function SettingsForm({ client }: { client: Client }) {
  const [name, setName] = useState(client?.name ?? '')
  const [company, setCompany] = useState(client?.company_name ?? '')
  const [phone, setPhone] = useState(client?.phone ?? '')
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState('')

  const save = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)
    setError('')
    const res = await fetch('/api/account/settings', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: name || null, company_name: company || null, phone: phone || null }),
    })
    if (!res.ok) {
      const data = await res.json()
      setError(data.error ?? 'Save failed')
    } else {
      setSaved(true)
      setTimeout(() => setSaved(false), 2000)
    }
    setSaving(false)
  }

  return (
    <form onSubmit={save} className="space-y-4 rounded-2xl border border-border bg-white p-6">
      {error && <div className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-600">{error}</div>}
      {[
        { label: 'Full Name', value: name, set: setName, placeholder: 'Your name' },
        { label: 'Company Name', value: company, set: setCompany, placeholder: 'Your company' },
        { label: 'Phone', value: phone, set: setPhone, placeholder: '+1 (416) 000-0000' },
      ].map(({ label, value, set, placeholder }) => (
        <div key={label}>
          <label className="mb-1.5 block text-sm font-medium text-black">{label}</label>
          <input value={value} onChange={(e) => set(e.target.value)} placeholder={placeholder}
            className="w-full rounded-lg border border-border bg-cream px-3 py-2.5 text-sm focus:border-orange focus:outline-none" />
        </div>
      ))}
      <button type="submit" disabled={saving}
        className="w-full rounded-lg bg-black px-4 py-3 text-sm font-semibold text-white transition hover:bg-orange disabled:opacity-50">
        {saved ? 'Saved!' : saving ? 'Saving...' : 'Save Changes'}
      </button>
    </form>
  )
}
