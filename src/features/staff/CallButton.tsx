'use client'
import { useActionState } from 'react'
import { callOnLine } from '@/server/actions/staff'

/** Call on the shared line: opens the call in the Almash hub's browser phone. Greet with your own name; your own number is never used. */
export function CallButton({ kind, id, className }: { kind: 'lead' | 'booking' | 'call'; id: string; className: string }) {
  const [state, run, pending] = useActionState(callOnLine, { message: '' })
  return (
    <form action={run} className="inline-flex flex-wrap items-center gap-2" data-testid="call-shared-line">
      <input type="hidden" name="kind" value={kind} /><input type="hidden" name="id" value={id} />
      <button className={className} disabled={pending} title={pending ? 'One moment: this is still working.' : undefined}>{pending ? 'Opening' : 'Call'}</button>
      {state.message && <span role="alert" className="text-sm text-red-700">{state.message}</span>}
    </form>
  )
}
