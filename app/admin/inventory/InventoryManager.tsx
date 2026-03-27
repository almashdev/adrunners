'use client'

import { useState } from 'react'

type Zone = { id: string; name: string }
type Slot = {
  id: string
  zone_id: string
  format: string
  side: string
  slot_size: string
  total_slots: number
  slots_remaining: number
  price_cad: number | null
  active: boolean
  notes: string | null
  adrunners_zones?: { name: string }
}

const FORMATS = ['door_hanger', 'flyer', 'postcard']
const SIDES = ['front', 'back']
const SLOT_SIZES = ['full', 'half', 'quarter']

const blank = {
  zone_id: '', format: 'door_hanger', side: 'front', slot_size: 'full',
  total_slots: 1, slots_remaining: 1, price_cad: '', notes: '', active: true,
}

export default function InventoryManager({ inventory, zones }: { inventory: Slot[]; zones: Zone[] }) {
  const [slots, setSlots] = useState<Slot[]>(inventory)
  const [form, setForm] = useState<Record<string, unknown>>(blank)
  const [editing, setEditing] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const save = async () => {
    setSaving(true)
    if (editing) {
      const res = await fetch(`/api/admin/inventory/${editing}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      })
      if (res.ok) {
        const updated = await res.json()
        setSlots((prev) => prev.map((s) => (s.id === editing ? updated : s)))
        setEditing(null)
        setForm(blank)
      }
    } else {
      const res = await fetch('/api/admin/inventory', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      })
      if (res.ok) {
        window.location.reload()
      }
    }
    setSaving(false)
  }

  const del = async (id: string) => {
    if (!confirm('Delete this slot?')) return
    await fetch(`/api/admin/inventory/${id}`, { method: 'DELETE' })
    setSlots((prev) => prev.filter((s) => s.id !== id))
  }

  const startEdit = (slot: Slot) => {
    setEditing(slot.id)
    setForm({ ...slot, price_cad: slot.price_cad ?? '' })
  }

  return (
    <div className="space-y-6">
      {/* Form */}
      <div className="rounded-xl border border-border bg-white p-6">
        <h2 className="mb-4 font-display text-base font-bold text-black">
          {editing ? 'Edit Slot' : 'Add Slot'}
        </h2>
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
          <div>
            <label className="mb-1 block text-xs font-medium text-mid">Zone</label>
            <select value={form.zone_id as string} onChange={(e) => setForm({ ...form, zone_id: e.target.value })}
              className="w-full rounded-lg border border-border bg-cream px-3 py-2 text-sm focus:border-orange focus:outline-none">
              <option value="">Select zone</option>
              {zones.map((z) => <option key={z.id} value={z.id}>{z.name}</option>)}
            </select>
          </div>
          {[
            { label: 'Format', key: 'format', options: FORMATS },
            { label: 'Side', key: 'side', options: SIDES },
            { label: 'Slot Size', key: 'slot_size', options: SLOT_SIZES },
          ].map(({ label, key, options }) => (
            <div key={key}>
              <label className="mb-1 block text-xs font-medium text-mid">{label}</label>
              <select value={form[key] as string} onChange={(e) => setForm({ ...form, [key]: e.target.value })}
                className="w-full rounded-lg border border-border bg-cream px-3 py-2 text-sm focus:border-orange focus:outline-none">
                {options.map((o) => <option key={o} value={o}>{o}</option>)}
              </select>
            </div>
          ))}
          {[
            { label: 'Total Slots', key: 'total_slots', type: 'number' },
            { label: 'Remaining', key: 'slots_remaining', type: 'number' },
            { label: 'Price (CAD)', key: 'price_cad', type: 'number' },
          ].map(({ label, key, type }) => (
            <div key={key}>
              <label className="mb-1 block text-xs font-medium text-mid">{label}</label>
              <input type={type} value={form[key] as string} onChange={(e) => setForm({ ...form, [key]: e.target.value })}
                className="w-full rounded-lg border border-border bg-cream px-3 py-2 text-sm focus:border-orange focus:outline-none" />
            </div>
          ))}
          <div className="col-span-2">
            <label className="mb-1 block text-xs font-medium text-mid">Notes</label>
            <input value={form.notes as string} onChange={(e) => setForm({ ...form, notes: e.target.value })}
              className="w-full rounded-lg border border-border bg-cream px-3 py-2 text-sm focus:border-orange focus:outline-none" />
          </div>
          <div className="flex items-end gap-2">
            <button onClick={save} disabled={saving || !form.zone_id}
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

      {/* Table */}
      <div className="overflow-hidden rounded-xl border border-border bg-white">
        <table className="w-full text-sm">
          <thead className="border-b border-border bg-cream">
            <tr>
              {['Zone', 'Format', 'Side', 'Size', 'Total', 'Remaining', 'Price', 'Status', ''].map((h) => (
                <th key={h} className="px-4 py-3 text-left text-xs font-semibold text-mid">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {slots.map((s) => (
              <tr key={s.id} className="border-b border-border last:border-0 hover:bg-cream/50">
                <td className="px-4 py-3">{s.adrunners_zones?.name ?? '-'}</td>
                <td className="px-4 py-3">{s.format}</td>
                <td className="px-4 py-3">{s.side}</td>
                <td className="px-4 py-3">{s.slot_size}</td>
                <td className="px-4 py-3">{s.total_slots}</td>
                <td className="px-4 py-3">
                  <span className={s.slots_remaining === 0 ? 'font-bold text-red-600' : ''}>
                    {s.slots_remaining}
                  </span>
                </td>
                <td className="px-4 py-3">{s.price_cad ? `$${s.price_cad}` : '-'}</td>
                <td className="px-4 py-3">
                  <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                    !s.active ? 'bg-gray-100 text-gray-500' :
                    s.slots_remaining === 0 ? 'bg-red-100 text-red-700' :
                    'bg-green-100 text-green-700'
                  }`}>
                    {!s.active ? 'Inactive' : s.slots_remaining === 0 ? 'Sold Out' : 'Available'}
                  </span>
                </td>
                <td className="px-4 py-3">
                  <div className="flex gap-2">
                    <button onClick={() => startEdit(s)} className="text-xs text-orange hover:underline">Edit</button>
                    <button onClick={() => del(s.id)} className="text-xs text-red-500 hover:underline">Delete</button>
                  </div>
                </td>
              </tr>
            ))}
            {slots.length === 0 && (
              <tr><td colSpan={9} className="px-4 py-10 text-center text-mid">No inventory slots.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}
