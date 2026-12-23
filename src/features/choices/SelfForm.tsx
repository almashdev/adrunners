'use client'

import { useActionState, type ReactNode } from 'react'
import type { ChoiceState } from '@/server/actions/choices'
import { Said } from '@almash/kit/ui/said'

const start: ChoiceState = { ok: true, message: '' }
export const sbtn = 'btn btn--primary btn-shimmer inline-flex min-h-[48px] items-center justify-center rounded-xl bg-brand-dark px-6 py-3 font-semibold text-white transition-colors hover:bg-brand-deep disabled:opacity-60'
export const qbtn = 'inline-flex min-h-[44px] items-center justify-center rounded-xl border border-border bg-white px-5 py-2 text-sm font-semibold text-black transition-colors hover:border-mid disabled:opacity-60'
export const field = 'min-h-[48px] w-full rounded-xl border border-border bg-white px-3 text-base text-black focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20'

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
