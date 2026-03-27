'use client'

import { useState } from 'react'

type Quote = {
  id: string
  client_email: string
  client_name: string | null
  format: string | null
  quantity: number | null
  campaign_type: string | null
  status: string
  quoted_amount_cad: number | null
  valid_until: string | null
  notes: string | null
  created_at: string
}

const STATUS_COLORS: Record<string, string> = {
  pending: 'bg-yellow-100 text-yellow-700',
  sent: 'bg-blue-100 text-blue-700',
  accepted: 'bg-green-100 text-green-700',
  declined: 'bg-red-100 text-red-700',
}

export default function QuoteManager({ quotes: initial }: { quotes: Quote[] }) {
  const [quotes, setQuotes] = useState<Quote[]>(initial)
  const [editing, setEditing] = useState<string | null>(null)
  const [amount, setAmount] = useState('')
  const [validUntil, setValidUntil] = useState('')
  const [notes, setNotes] = useState('')
  const [saving, setSaving] = useState(false)

  const startSend = (q: Quote) => {
    setEditing(q.id)
    setAmount(q.quoted_amount_cad?.toString() ?? '')
    setValidUntil(q.valid_until ?? '')
    setNotes(q.notes ?? '')
  }

  const sendQuote = async () => {
    if (!editing) return
    setSaving(true)
    const res = await fetch(`/api/admin/quotes/${editing}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        quoted_amount_cad: Number(amount),
        valid_until: validUntil || null,
        notes: notes || null,
        status: 'sent',
      }),
    })
    if (res.ok) {
      const updated = await res.json()
      setQuotes((prev) => prev.map((q) => (q.id === editing ? updated : q)))
      setEditing(null)
    }
    setSaving(false)
  }

  return (
    <div className="space-y-4">
      {editing && (
        <div className="rounded-xl border border-orange bg-orange-light p-6">
          <h2 className="mb-4 font-display text-base font-bold text-black">Send Quote</h2>
          <div className="flex flex-wrap gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-mid">Amount CAD*</label>
              <input type="number" value={amount} onChange={(e) => setAmount(e.target.value)}
                className="rounded-lg border border-border bg-white px-3 py-2 text-sm focus:border-orange focus:outline-none" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-mid">Valid Until</label>
              <input type="date" value={validUntil} onChange={(e) => setValidUntil(e.target.value)}
                className="rounded-lg border border-border bg-white px-3 py-2 text-sm focus:border-orange focus:outline-none" />
            </div>
            <div className="flex-1 min-w-48">
              <label className="mb-1 block text-xs font-medium text-mid">Notes</label>
              <input value={notes} onChange={(e) => setNotes(e.target.value)}
                className="w-full rounded-lg border border-border bg-white px-3 py-2 text-sm focus:border-orange focus:outline-none" />
            </div>
            <div className="flex items-end gap-2">
              <button onClick={sendQuote} disabled={saving || !amount}
                className="rounded-lg bg-black px-4 py-2 text-sm font-semibold text-white transition hover:bg-orange disabled:opacity-50">
                {saving ? 'Sending...' : 'Send Quote'}
              </button>
              <button onClick={() => setEditing(null)}
                className="rounded-lg border border-border px-4 py-2 text-sm text-mid hover:text-black">
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="overflow-hidden rounded-xl border border-border bg-white">
        <table className="w-full text-sm">
          <thead className="border-b border-border bg-cream">
            <tr>
              {['Client', 'Type', 'Format', 'Qty', 'Amount', 'Valid Until', 'Status', ''].map((h) => (
                <th key={h} className="px-4 py-3 text-left text-xs font-semibold text-mid">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {quotes.map((q) => (
              <tr key={q.id} className="border-b border-border last:border-0 hover:bg-cream/50">
                <td className="px-4 py-3">
                  <div className="text-sm font-medium">{q.client_name ?? '-'}</div>
                  <div className="text-xs text-mid">{q.client_email}</div>
                </td>
                <td className="px-4 py-3 capitalize">{q.campaign_type ?? '-'}</td>
                <td className="px-4 py-3">{q.format ?? '-'}</td>
                <td className="px-4 py-3">{q.quantity?.toLocaleString() ?? '-'}</td>
                <td className="px-4 py-3">{q.quoted_amount_cad ? `$${Number(q.quoted_amount_cad).toLocaleString()}` : '-'}</td>
                <td className="px-4 py-3 text-mid">{q.valid_until ?? '-'}</td>
                <td className="px-4 py-3">
                  <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_COLORS[q.status] ?? 'bg-gray-100 text-gray-500'}`}>
                    {q.status}
                  </span>
                </td>
                <td className="px-4 py-3">
                  {q.status === 'pending' && (
                    <button onClick={() => startSend(q)} className="text-xs text-orange hover:underline">Send Quote</button>
                  )}
                </td>
              </tr>
            ))}
            {quotes.length === 0 && (
              <tr><td colSpan={8} className="px-4 py-10 text-center text-mid">No quotes yet.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}
