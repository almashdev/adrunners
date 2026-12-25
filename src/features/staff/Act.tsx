'use client'

import { startTransition, useActionState, type FormEvent, type ReactNode } from 'react'
import { act, type ActState } from '@/server/actions/staff'
import { Said } from '@almash/kit/ui/said'
import { StepUp } from './StepUp'
import { sbtn, sbtn2 } from './styles'

const start: ActState = { ok: true, message: '' }

/** One staff form: posts to the single staff action, keeps what was typed, shows the database's refusal in plain words. */
export function Act({ action, hidden = {}, children, label, quiet = false, className = '', guide }: { action: string; hidden?: Record<string, string>; children?: ReactNode; label: string; quiet?: boolean; className?: string; guide?: string }) {
  const [state, run, pending] = useActionState(act, start)
  return (
    // sent from onSubmit so React does not clear the form after a reply: a refused entry keeps what was typed
    <form action={run} onSubmit={(e: FormEvent<HTMLFormElement>) => { e.preventDefault(); const data = new FormData(e.currentTarget); startTransition(() => run(data)) }} className={className}>
      <input type="hidden" name="_action" value={action} />
      {Object.entries(hidden).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      {children}
      <button type="submit" disabled={pending} title={pending ? 'One moment: this is still working.' : undefined} data-guide={guide} className={quiet ? sbtn2 : sbtn}>{pending ? 'Saving' : label}</button>
      {state.ok ? <Said text={state.message} at={state} className="mt-1 text-sm text-mid" /> : state.message && <p role="alert" className="mt-1 text-sm font-semibold text-red-700">{state.message}</p>}
      {state.stepUp && <StepUp />}
    </form>
  )
}
