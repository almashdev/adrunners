'use client'

import { startTransition, useActionState, useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { act, type ActState } from '@/server/actions/staff'
import { Said } from '@almash/kit/ui/said'
import { StepUp } from './StepUp'
import { sbtn, sbtn2 } from './styles'

const start: ActState = { ok: true, message: '' }
/** the time in which the kit's one-press guard (@almash/kit ui/one-press) takes a second send for a double press */
const DOUBLE_PRESS_MS = 500

/** One staff form: posts to the single staff action, keeps what was typed, shows the database's refusal in plain words. */
export function Act({ action, hidden = {}, children, label, quiet = false, className = '', guide }: { action: string; hidden?: Record<string, string>; children?: ReactNode; label: string; quiet?: boolean; className?: string; guide?: string }) {
  const [state, run, pending] = useActionState(act, start)
  // An on/off button asks for the other thing once its answer is in, often within the time of a double press. The one-press
  // guard drops a send in that time, so the button stays shut until it is over: no press is lost, and a double press does
  // not undo itself.
  const asks = JSON.stringify([action, hidden]), [sent, setSent] = useState<string | null>(null)
  useEffect(() => { if (sent === null) return; const t = setTimeout(() => setSent(null), DOUBLE_PRESS_MS); return () => clearTimeout(t) }, [sent])
  const busy = pending || (sent !== null && sent !== asks)
  return (
    // sent from onSubmit so React does not clear the form after a reply: a refused entry keeps what was typed
    <form action={run} onSubmit={(e: FormEvent<HTMLFormElement>) => { e.preventDefault(); const data = new FormData(e.currentTarget); setSent(asks); startTransition(() => run(data)) }} className={className}>
      <input type="hidden" name="_action" value={action} />
      {Object.entries(hidden).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      {children}
      <button type="submit" disabled={busy} title={busy ? 'One moment: this is still working.' : undefined} data-guide={guide} className={quiet ? sbtn2 : sbtn}>{busy ? 'Saving' : label}</button>
      {state.ok ? <Said text={state.message} at={state} className="mt-1 text-sm text-mid" /> : state.message && <p role="alert" className="mt-1 text-sm font-semibold text-red-700">{state.message}</p>}
      {state.stepUp && <StepUp />}
    </form>
  )
}
