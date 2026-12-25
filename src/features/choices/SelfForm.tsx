'use client'

import { useActionState, type ReactNode } from 'react'
import type { ChoiceState } from '@/server/actions/choices'
import { Said } from '@almash/kit/ui/said'
import { sbtn, qbtn } from './classes'

const start: ChoiceState = { ok: true, message: '' }

/** A form for one of a person's own actions. The button shows it is busy, a refusal is said in plain words beside the
 *  button and what was typed is kept. */
export function SelfForm({ run, label, children, quiet = false, className = 'space-y-4', fields = {} }: {
  run: (prev: ChoiceState, form: FormData) => Promise<ChoiceState>; label: string; children?: ReactNode; quiet?: boolean; className?: string; fields?: Record<string, string> }) {
  const [state, go, pending] = useActionState(run, start)
  return (
    <form action={go} className={`${className} min-w-0`}>
      {Object.entries(fields).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      {children}
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={pending} title={pending ? 'One moment: this is still working.' : undefined} aria-busy={pending} className={quiet ? qbtn : sbtn}>{pending ? 'Saving' : label}</button>
        {state.ok ? <Said text={state.message} at={state} className="text-sm font-semibold text-emerald-800" /> : state.message && <p role="alert" className="text-sm font-semibold text-red-700">{state.message}</p>}
      </div>
    </form>
  )
}
