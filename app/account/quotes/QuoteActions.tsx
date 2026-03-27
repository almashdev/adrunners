'use client'

import { useState } from 'react'

export default function QuoteActions({ quoteId }: { quoteId: string }) {
  const [loading, setLoading] = useState<'accept' | 'decline' | null>(null)
  const [done, setDone] = useState<string | null>(null)

  const act = async (action: 'accept' | 'decline') => {
    setLoading(action)
    const res = await fetch(`/api/account/quotes/${quoteId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action }),
    })
    if (res.ok) setDone(action)
    setLoading(null)
  }

  if (done) {
    return (
      <p className={`mt-4 text-sm font-medium ${done === 'accept' ? 'text-green-600' : 'text-mid'}`}>
        {done === 'accept' ? 'Quote accepted. We\'ll be in touch!' : 'Quote declined.'}
      </p>
    )
  }

  return (
    <div className="mt-4 flex gap-2">
      <button onClick={() => act('accept')} disabled={loading !== null}
        className="rounded-lg bg-black px-4 py-2 text-sm font-semibold text-white transition hover:bg-orange disabled:opacity-50">
        {loading === 'accept' ? 'Accepting...' : 'Accept Quote'}
      </button>
      <button onClick={() => act('decline')} disabled={loading !== null}
        className="rounded-lg border border-border px-4 py-2 text-sm font-medium text-mid transition hover:text-black disabled:opacity-50">
        {loading === 'decline' ? 'Declining...' : 'Decline'}
      </button>
    </div>
  )
}
