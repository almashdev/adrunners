'use client'

import { useState } from 'react'

export default function PayInvoiceButton({ invoiceId }: { invoiceId: string }) {
  const [loading, setLoading] = useState(false)

  const pay = async () => {
    setLoading(true)
    const res = await fetch('/api/checkout/invoice', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ invoice_id: invoiceId }),
    })
    const data = await res.json()
    if (data.url) window.location.href = data.url
    else setLoading(false)
  }

  return (
    <button onClick={pay} disabled={loading}
      className="rounded-lg bg-orange px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-orange-dark disabled:opacity-50">
      {loading ? 'Loading...' : 'Pay Now'}
    </button>
  )
}
