'use client'

import { useState } from 'react'

type Invoice = {
  id: string
  campaign_id: string | null
  client_email: string
  amount_cad: number
  status: string
  due_date: string | null
  paid_at: string | null
  created_at: string
  adrunners_campaigns?: { campaign_number: string | null } | null
}

type Campaign = { id: string; campaign_number: string | null; client_email: string }

const STATUS_COLORS: Record<string, string> = {
  pending: 'bg-yellow-100 text-yellow-700',
  sent: 'bg-blue-100 text-blue-700',
  paid: 'bg-green-100 text-green-700',
}

export default function InvoiceManager({ invoices: initial, campaigns }: { invoices: Invoice[]; campaigns: Campaign[] }) {
  const [invoices, setInvoices] = useState<Invoice[]>(initial)
  const [form, setForm] = useState({ campaign_id: '', client_email: '', amount_cad: '', due_date: '' })
  const [saving, setSaving] = useState(false)

  const onCampaignChange = (id: string) => {
    const c = campaigns.find((c) => c.id === id)
    setForm({ ...form, campaign_id: id, client_email: c?.client_email ?? '' })
  }

  const create = async () => {
    setSaving(true)
    const res = await fetch('/api/admin/invoices', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...form, amount_cad: Number(form.amount_cad), due_date: form.due_date || null }),
    })
    if (res.ok) {
      const inv = await res.json()
      setInvoices((prev) => [inv, ...prev])
      setForm({ campaign_id: '', client_email: '', amount_cad: '', due_date: '' })
    }
    setSaving(false)
  }

  const updateStatus = async (id: string, status: string) => {
    const res = await fetch(`/api/admin/invoices/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status }),
    })
    if (res.ok) {
      const updated = await res.json()
      setInvoices((prev) => prev.map((inv) => (inv.id === id ? updated : inv)))
    }
  }

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-border bg-white p-6">
        <h2 className="mb-4 font-display text-base font-bold text-black">New Invoice</h2>
        <div className="flex flex-wrap gap-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-mid">Campaign</label>
            <select value={form.campaign_id} onChange={(e) => onCampaignChange(e.target.value)}
              className="rounded-lg border border-border bg-cream px-3 py-2 text-sm focus:border-orange focus:outline-none">
              <option value="">Select campaign</option>
              {campaigns.map((c) => (
                <option key={c.id} value={c.id}>{c.campaign_number ?? c.id.slice(0, 8)} — {c.client_email}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-mid">Client Email*</label>
            <input value={form.client_email} onChange={(e) => setForm({ ...form, client_email: e.target.value })}
              className="rounded-lg border border-border bg-cream px-3 py-2 text-sm focus:border-orange focus:outline-none" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-mid">Amount CAD*</label>
            <input type="number" value={form.amount_cad} onChange={(e) => setForm({ ...form, amount_cad: e.target.value })}
              className="rounded-lg border border-border bg-cream px-3 py-2 text-sm focus:border-orange focus:outline-none" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-mid">Due Date</label>
            <input type="date" value={form.due_date} onChange={(e) => setForm({ ...form, due_date: e.target.value })}
              className="rounded-lg border border-border bg-cream px-3 py-2 text-sm focus:border-orange focus:outline-none" />
          </div>
          <div className="flex items-end">
            <button onClick={create} disabled={saving || !form.client_email || !form.amount_cad}
              className="rounded-lg bg-black px-4 py-2 text-sm font-semibold text-white transition hover:bg-orange disabled:opacity-50">
              {saving ? 'Creating...' : 'Create Invoice'}
            </button>
          </div>
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-border bg-white">
        <table className="w-full text-sm">
          <thead className="border-b border-border bg-cream">
            <tr>
              {['Campaign', 'Client', 'Amount', 'Due', 'Status', 'Paid At', 'Actions'].map((h) => (
                <th key={h} className="px-4 py-3 text-left text-xs font-semibold text-mid">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {invoices.map((inv) => (
              <tr key={inv.id} className="border-b border-border last:border-0 hover:bg-cream/50">
                <td className="px-4 py-3 font-mono text-xs">{inv.adrunners_campaigns?.campaign_number ?? '-'}</td>
                <td className="px-4 py-3 text-mid">{inv.client_email}</td>
                <td className="px-4 py-3 font-semibold">${Number(inv.amount_cad).toLocaleString()}</td>
                <td className="px-4 py-3 text-mid">{inv.due_date ?? '-'}</td>
                <td className="px-4 py-3">
                  <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_COLORS[inv.status] ?? 'bg-gray-100 text-gray-500'}`}>
                    {inv.status}
                  </span>
                </td>
                <td className="px-4 py-3 text-mid text-xs">{inv.paid_at ? new Date(inv.paid_at).toLocaleDateString('en-CA') : '-'}</td>
                <td className="px-4 py-3">
                  <div className="flex gap-2">
                    {inv.status === 'pending' && (
                      <button onClick={() => updateStatus(inv.id, 'sent')} className="text-xs text-orange hover:underline">Send</button>
                    )}
                    {inv.status !== 'paid' && (
                      <button onClick={() => updateStatus(inv.id, 'paid')} className="text-xs text-green-600 hover:underline">Mark Paid</button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
            {invoices.length === 0 && (
              <tr><td colSpan={7} className="px-4 py-10 text-center text-mid">No invoices yet.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}
