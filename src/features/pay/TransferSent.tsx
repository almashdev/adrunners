'use client'

import { useActionState } from 'react'
import { transferSent, type PayState } from '@/server/actions/pay'

const start: PayState = { ok: true, message: '' }
const field = 'mt-1 min-h-[48px] w-full max-w-xs rounded-xl border border-border bg-white px-3 text-base text-black'
/** "I sent an e-Transfer": the amount and the bank's reference go to Finance, who look for the money (0107). */
export function TransferSent({ link, amount }: { link: string; amount: string }) {
  const [s, run, pending] = useActionState(transferSent, start)
  if (s.ok && s.message) return <p role="status" className="text-sm font-semibold text-emerald-800">{s.message}</p>
  return (
    <form action={run} className="space-y-3 border-t border-border pt-4" data-testid="transfer-sent">
      <input type="hidden" name="link" value={link} />
      <p className="text-sm font-semibold text-black">Already sent it? Tell us and we look for it right away.</p>
      <div><label htmlFor="transfer-amount" className="block text-sm font-semibold text-black">Amount you sent, dollars</label>
        <input id="transfer-amount" name="amount" inputMode="decimal" required maxLength={12} defaultValue={amount} autoComplete="off" className={field} /></div>
      <div><label htmlFor="transfer-ref" className="block text-sm font-semibold text-black">Bank reference number (optional)</label>
        <input id="transfer-ref" name="bank_reference" maxLength={40} autoComplete="off" autoCapitalize="characters" className={field} /></div>
      <button type="submit" disabled={pending} className="inline-flex min-h-[48px] items-center justify-center rounded-xl bg-brand-dark px-6 font-semibold text-white transition-colors hover:bg-brand-deep disabled:opacity-60">{pending ? 'One moment' : 'I sent an e-Transfer'}</button>
      {!s.ok && s.message && <p role="alert" className="text-sm font-semibold text-red-700">{s.message}</p>}
    </form>
  )
}
