'use client'

import { useActionState, type ReactNode } from 'react'
import { refundAct, type ActState } from '@/server/actions/staff'
import { sbtn, sbtn2 } from './styles'
import { Said } from '@almash/kit/ui/said'

const start: ActState = { ok: true, message: '' }

/** A refund form (ask, or an Admin's decision): the database says who may and how much; then the processor is asked. */
export function RefundForm({ action, hidden, label, quiet = false, children, className = '' }: { action: 'refund_ask' | 'refund_decide' | 'refund_retry'; hidden: Record<string, string>; label: string; quiet?: boolean; children?: ReactNode; className?: string }) {
  const [state, run, pending] = useActionState(refundAct, start)
  return (
    <form action={run} className={className}>
      <input type="hidden" name="_action" value={action} />
      {Object.entries(hidden).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      {children}
      <button type="submit" disabled={pending} title={pending ? 'One moment: this is still working.' : undefined} className={quiet ? sbtn2 : sbtn}>{pending ? 'Working' : label}</button>
      {state.ok ? <Said text={state.message} at={state} className="mt-1 text-sm text-mid" /> : state.message && <p role="alert" className="mt-1 text-sm font-semibold text-red-700">{state.message}</p>}
    </form>
  )
}
