'use client'

import { useActionState, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { startTip, type PayState } from '@/server/actions/pay'

const start: PayState = { ok: true, message: '' }
/** Pick a tip (the choices and limits come from Settings) or type an amount; the next page takes the payment. */
export function TipForm({ token, options }: { token: string; options: Array<{ value: string; label: string; amount: string }> }) {
  const [s, run, pending] = useActionState(startTip, start)
  const [pick, setPick] = useState(options.length ? options[Math.floor((options.length - 1) / 2)]!.value : 'other')
  const router = useRouter()
  useEffect(() => { if (s.ok && s.go) router.push(s.go) }, [s, router])
  const chosen = options.find((o) => o.value === pick)
  const box = 'flex min-h-[60px] cursor-pointer flex-col items-center justify-center rounded-xl border border-border bg-white px-2 py-2 text-center transition-colors has-[:checked]:border-brand-dark has-[:checked]:bg-brand-light has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-brand'
  return (
    <form action={run} className="mt-4 space-y-3" data-testid="tip-form">
      <input type="hidden" name="token" value={token} />
      <fieldset className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <legend className="sr-only">Tip amount</legend>
        {options.map((o) => (
          <label key={o.value} className={box}><input type="radio" name="pick" value={o.value} checked={pick === o.value} onChange={() => setPick(o.value)} className="sr-only" />
            <span className="font-display text-lg font-bold text-black">{o.label}</span><span className="text-sm text-mid">{o.amount}</span></label>))}
        <label className={box}><input type="radio" name="pick" value="other" checked={pick === 'other'} onChange={() => setPick('other')} className="sr-only" /><span className="font-display text-lg font-bold text-black">Other</span><span className="text-sm text-mid">You choose</span></label>
      </fieldset>
      {pick === 'other' && <div><label htmlFor="tip-amount" className="block text-sm font-semibold text-black">Amount, dollars</label>
        <input id="tip-amount" name="amount" inputMode="decimal" required maxLength={12} autoComplete="off" className="mt-1 min-h-[48px] w-full max-w-xs rounded-xl border border-border bg-white px-3 text-base text-black" /></div>}
      <button type="submit" disabled={pending} className="inline-flex min-h-[48px] items-center justify-center rounded-xl bg-brand-dark px-6 font-semibold text-white transition-colors hover:bg-brand-deep disabled:opacity-60">{pending ? 'One moment' : chosen ? `Tip ${chosen.amount}` : 'Leave this tip'}</button>
      {!s.ok && s.message && <p role="alert" className="text-sm font-semibold text-red-700">{s.message}</p>}
    </form>
  )
}
