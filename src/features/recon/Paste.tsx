'use client'

import { startTransition, useActionState, type FormEvent } from 'react'
import { pasteBankLines } from '@/server/actions/recon'
import type { ActState } from '@/server/actions/staff'
import { sbtn, sinput } from '@/features/staff/styles'
import { StepUp } from '@/features/staff/StepUp'
import { Said } from '@almash/kit/ui/said'

const start: ActState = { ok: true, message: '' }

/** Paste rows copied from the bank's statement page or CSV: date, description and amount (or debit and credit). */
export function PasteLines() {
  const [state, run, pending] = useActionState(pasteBankLines, start)
  return (
    <form action={run} onSubmit={(e: FormEvent<HTMLFormElement>) => { e.preventDefault(); const data = new FormData(e.currentTarget); startTransition(() => run(data)) }} className="space-y-2">
      <label className="text-xs font-semibold uppercase tracking-wide text-mid" htmlFor="lines">Bank lines</label>
      <textarea id="lines" name="lines" rows={8} required className={`${sinput} py-2 font-mono text-sm`} placeholder={'2026-11-14, E-TRANSFER FROM ADVERTISER, 450.00\n2026-11-15, E-TRANSFER TO DISTRIBUTOR, -70.00'} />
      <p className="text-xs text-mid">One line per row, copied from the bank. Dates as YYYY-MM-DD or MM/DD/YYYY. Money out is negative, in brackets or in a debit column. A row pasted twice is added once.</p>
      <button type="submit" disabled={pending} className={sbtn}>{pending ? 'Saving' : 'Add the lines'}</button>
      {state.ok ? <Said text={state.message} at={state} className="mt-1 text-sm text-mid" /> : state.message && <p role="alert" className="mt-1 text-sm font-semibold text-red-700">{state.message}</p>}
      {state.stepUp && <StepUp />}
    </form>
  )
}
