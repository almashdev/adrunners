'use client'

import { useState } from 'react'

type Bundle = {
  id: string
  name: string
  description: string | null
  includes: unknown
  price_cad: number
  stripe_price_id: string | null
  active: boolean
}

const blank = { name: '', description: '', price_cad: '', stripe_price_id: '', includes: '{}', active: true }

export default function BundleManager({ bundles: initial }: { bundles: Bundle[] }) {
  const [bundles, setBundles] = useState<Bundle[]>(initial)
  const [form, setForm] = useState<Record<string, unknown>>(blank)
  const [editing, setEditing] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const save = async () => {
    setSaving(true)
    const payload = {
      ...form,
      price_cad: Number(form.price_cad),
      includes: typeof form.includes === 'string' ? JSON.parse(form.includes as string) : form.includes,
    }
    if (editing) {
      const res = await fetch(`/api/admin/bundles/${editing}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      if (res.ok) {
        const updated = await res.json()
        setBundles((prev) => prev.map((b) => (b.id === editing ? updated : b)))
        setEditing(null)
        setForm(blank)
      }
    } else {
      const res = await fetch('/api/admin/bundles', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      if (res.ok) {
        const created = await res.json()
        setBundles((prev) => [created, ...prev])
        setForm(blank)
      }
    }
    setSaving(false)
  }

  const del = async (id: string) => {
    if (!confirm('Delete this bundle?')) return
    await fetch(`/api/admin/bundles/${id}`, { method: 'DELETE' })
    setBundles((prev) => prev.filter((b) => b.id !== id))
  }

  const startEdit = (b: Bundle) => {
    setEditing(b.id)
    setForm({ ...b, includes: JSON.stringify(b.includes ?? {}), price_cad: b.price_cad })
  }

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-border bg-white p-6">
        <h2 className="mb-4 font-display text-base font-bold text-black">{editing ? 'Edit Bundle' : 'New Bundle'}</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          {[
            { label: 'Name*', key: 'name' },
            { label: 'Stripe Price ID', key: 'stripe_price_id' },
            { label: 'Price CAD*', key: 'price_cad', type: 'number' },
          ].map(({ label, key, type }) => (
            <div key={key}>
              <label className="mb-1 block text-xs font-medium text-mid">{label}</label>
              <input type={type ?? 'text'} value={form[key] as string}
                onChange={(e) => setForm({ ...form, [key]: e.target.value })}
                className="w-full rounded-lg border border-border bg-cream px-3 py-2 text-sm focus:border-orange focus:outline-none" />
            </div>
          ))}
          <div>
            <label className="mb-1 block text-xs font-medium text-mid">Description</label>
            <textarea value={form.description as string} onChange={(e) => setForm({ ...form, description: e.target.value })}
              rows={2} className="w-full rounded-lg border border-border bg-cream px-3 py-2 text-sm focus:border-orange focus:outline-none" />
          </div>
          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-medium text-mid">Includes (JSON)</label>
            <textarea value={form.includes as string} onChange={(e) => setForm({ ...form, includes: e.target.value })}
              rows={3} className="w-full rounded-lg border border-border bg-cream px-3 py-2 font-mono text-xs focus:border-orange focus:outline-none" />
          </div>
          <div className="flex items-center gap-2">
            <input type="checkbox" id="active" checked={form.active as boolean}
              onChange={(e) => setForm({ ...form, active: e.target.checked })} />
            <label htmlFor="active" className="text-sm text-mid">Active</label>
          </div>
        </div>
        <div className="mt-4 flex gap-2">
          <button onClick={save} disabled={saving || !form.name || !form.price_cad}
            className="rounded-lg bg-black px-4 py-2 text-sm font-semibold text-white transition hover:bg-orange disabled:opacity-50">
            {saving ? 'Saving...' : editing ? 'Update' : 'Create'}
          </button>
          {editing && (
            <button onClick={() => { setEditing(null); setForm(blank) }}
              className="rounded-lg border border-border px-4 py-2 text-sm text-mid hover:text-black">
              Cancel
            </button>
          )}
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-border bg-white">
        <table className="w-full text-sm">
          <thead className="border-b border-border bg-cream">
            <tr>
              {['Name', 'Price', 'Stripe ID', 'Status', ''].map((h) => (
                <th key={h} className="px-4 py-3 text-left text-xs font-semibold text-mid">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {bundles.map((b) => (
              <tr key={b.id} className="border-b border-border last:border-0 hover:bg-cream/50">
                <td className="px-4 py-3 font-medium">{b.name}</td>
                <td className="px-4 py-3">${Number(b.price_cad).toLocaleString()}</td>
                <td className="px-4 py-3 font-mono text-xs text-mid">{b.stripe_price_id ?? '-'}</td>
                <td className="px-4 py-3">
                  <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${b.active ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-500'}`}>
                    {b.active ? 'Active' : 'Inactive'}
                  </span>
                </td>
                <td className="px-4 py-3">
                  <div className="flex gap-2">
                    <button onClick={() => startEdit(b)} className="text-xs text-orange hover:underline">Edit</button>
                    <button onClick={() => del(b.id)} className="text-xs text-red-500 hover:underline">Delete</button>
                  </div>
                </td>
              </tr>
            ))}
            {bundles.length === 0 && (
              <tr><td colSpan={5} className="px-4 py-10 text-center text-mid">No bundles yet.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}
