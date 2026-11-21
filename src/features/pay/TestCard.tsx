'use client'

import { useActionState } from 'react'
import { payWithTestCard, type PayState } from '@/server/actions/pay'

/** Test mode only (the fake provider): plays the card frame with the provider's test cards. */
export function TestCard({ link, total }: { link: string; total: string }) {
  const [s, run, pending] = useActionState(payWithTestCard, { ok: true, message: '' } as PayState)
  return (
    <form action={run} className="space-y-3" data-testid="pay-form">
      <input type="hidden" name="link" value={link} />
      <label className="block text-sm font-semibold text-black" htmlFor="test-card">Test card</label>
      <select id="test-card" name="card" defaultValue="4242424242424242" className="min-h-[48px] w-full rounded-xl border border-border bg-white px-3 text-base">
        <option value="4242424242424242">Visa, approved</option><option value="4000000000000002">Declined</option><option value="4000000000009995">Not enough funds</option>
      </select>
      <p className="text-xs text-mid">Test mode: no real card is charged.</p>
      <button type="submit" disabled={pending} className="inline-flex min-h-[48px] items-center justify-center rounded-xl bg-brand-dark px-6 font-semibold text-white hover:bg-brand-deep disabled:opacity-60">{pending ? 'Paying' : `Pay ${total}`}</button>
      {s.message && <p role={s.ok ? 'status' : 'alert'} className={`text-sm ${s.ok ? 'text-mid' : 'font-semibold text-red-700'}`}>{s.message}</p>}
    </form>
  )
}
