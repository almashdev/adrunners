'use client'

import { useState } from 'react'

type Rule = {
  id: string
  type: string
  format: string | null
  quantity_min: number | null
  quantity_max: number | null
  price_per_unit_cad: number | null
  flat_price_cad: number | null
  notes: string | null
  active: boolean
}

const blank = {
  type: 'printing', format: '', quantity_min: '', quantity_max: '',
  price_per_unit_cad: '', flat_price_cad: '', notes: '', active: true,
}

export default function PricingEditor({ rules: initial }: { rules: Rule[] }) {
  const [rules, setRules] = useState<Rule[]>(initial)
  const [form, setForm] = useState<Record<string, unknown>>(blank)
  const [editing, setEditing] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const toNum = (v: unknown) => v === '' || v === null ? null : Number(v)

  const save = async () => {
    setSaving(true)
    const payload = {
      ...form,
      quantity_min: toNum(form.quantity_min),
      quantity_max: toNum(form.quantity_max),
      price_per_unit_cad: toNum(form.price_per_unit_cad),
      flat_price_cad: toNum(form.flat_price_cad),
      format: form.format || null,
    }
    if (editing) {
      const res = await fetch(`/api/admin/pricing/${editing}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      if (res.ok) {
        const updated = await res.json()
        setRules((prev) => prev.map((r) => (r.id === editing ? updated : r)))
        setEditing(null); setForm(blank)
      }
    } else {
      const res = await fetch('/api/admin/pricing', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      if (res.ok) {
        const created = await res.json()
        setRules((prev) => [...prev, created])
        setForm(blank)
      }
    }
    setSaving(false)
  }

  const del = async (id: string) => {
    if (!confirm('Delete this rule?')) return
    await fetch(`/api/admin/pricing/${id}`, { method: 'DELETE' })
    setRules((prev) => prev.filter((r) => r.id !== id))
  }

  const startEdit = (r: Rule) => {
    setEditing(r.id)
    setForm({ ...r, quantity_min: r.quantity_min ?? '', quantity_max: r.quantity_max ?? '',
      price_per_unit_cad: r.price_per_unit_cad ?? '', flat_price_cad: r.flat_price_cad ?? '',
      format: r.format ?? '', notes: r.notes ?? '' })
  }

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-border bg-white p-6">
        <h2 className="mb-4 font-display text-base font-bold text-black">{editing ? 'Edit Rule' : 'Add Rule'}</h2>
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
          <div>
            <label className="mb-1 block text-xs font-medium text-mid">Type*</label>
            <select value={form.type as string} onChange={(e) => setForm({ ...form, type: e.target.value })}
              className="w-full rounded-lg border border-border bg-cream px-3 py-2 text-sm focus:border-orange focus:outline-none">
              {['printing', 'distribution', 'bundle'].map((t) => (
                <option key={t} value={t}>{t}</option>
              ))}
            </select>
          </div>
          {[
            { label: 'Format', key: 'format' },
            { label: 'Notes/Key', key: 'notes' },
            { label: 'Qty Min', key: 'quantity_min', type: 'number' },
            { label: 'Qty Max', key: 'quantity_max', type: 'number' },
            { label: 'Price/Unit CAD', key: 'price_per_unit_cad', type: 'number' },
            { label: 'Flat Price CAD', key: 'flat_price_cad', type: 'number' },
          ].map(({ label, key, type }) => (
            <div key={key}>
              <label className="mb-1 block text-xs font-medium text-mid">{label}</label>
              <input type={type ?? 'text'} value={form[key] as string}
                onChange={(e) => setForm({ ...form, [key]: e.target.value })}
                className="w-full rounded-lg border border-border bg-cream px-3 py-2 text-sm focus:border-orange focus:outline-none" />
            </div>
          ))}
          <div className="flex items-end gap-2">
            <button onClick={save} disabled={saving}
              className="rounded-lg bg-black px-4 py-2 text-sm font-semibold text-white transition hover:bg-orange disabled:opacity-50">
              {saving ? 'Saving...' : editing ? 'Update' : 'Add'}
            </button>
            {editing && (
              <button onClick={() => { setEditing(null); setForm(blank) }}
                className="rounded-lg border border-border px-4 py-2 text-sm text-mid hover:text-black">
                Cancel
              </button>
            )}
          </div>
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-border bg-white">
        <table className="w-full text-sm">
          <thead className="border-b border-border bg-cream">
            <tr>
              {['Type', 'Format', 'Notes/Key', 'Qty Min', 'Qty Max', 'Price/Unit', 'Flat Price', 'Active', ''].map((h) => (
                <th key={h} className="px-3 py-3 text-left text-xs font-semibold text-mid">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rules.map((r) => (
              <tr key={r.id} className="border-b border-border last:border-0 hover:bg-cream/50">
                <td className="px-3 py-3">{r.type}</td>
                <td className="px-3 py-3 text-mid">{r.format ?? '-'}</td>
                <td className="px-3 py-3 font-mono text-xs">{r.notes ?? '-'}</td>
                <td className="px-3 py-3">{r.quantity_min ?? '-'}</td>
                <td className="px-3 py-3">{r.quantity_max ?? '-'}</td>
                <td className="px-3 py-3">{r.price_per_unit_cad ?? '-'}</td>
                <td className="px-3 py-3">{r.flat_price_cad ?? '-'}</td>
                <td className="px-3 py-3">
                  <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${r.active ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-500'}`}>
                    {r.active ? 'Yes' : 'No'}
                  </span>
                </td>
                <td className="px-3 py-3">
                  <div className="flex gap-2">
                    <button onClick={() => startEdit(r)} className="text-xs text-orange hover:underline">Edit</button>
                    <button onClick={() => del(r.id)} className="text-xs text-red-500 hover:underline">Del</button>
                  </div>
                </td>
              </tr>
            ))}
            {rules.length === 0 && (
              <tr><td colSpan={9} className="px-4 py-10 text-center text-mid">No pricing rules yet.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}
