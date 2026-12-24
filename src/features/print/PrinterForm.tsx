'use client'

import { useRouter } from 'next/navigation'
import { useState, type FormEvent, type ReactNode } from 'react'

const btn = 'inline-flex min-h-[48px] items-center justify-center rounded-xl bg-brand-dark px-6 font-semibold text-white hover:bg-brand-deep disabled:opacity-60'
/** One form of the printer's page: sent to /api/print-job, a refusal is shown in plain words and what was typed stays. */
export function PrinterForm({ token, what, label, children, className = 'space-y-4' }: { token: string; what: string; label: string; children?: ReactNode; className?: string }) {
  const router = useRouter()
  const [state, setState] = useState<{ busy: boolean; error?: string }>({ busy: false })
  async function send(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const body = new FormData(e.currentTarget)
    setState({ busy: true })
    try {
      const r = await fetch(`/api/print-job/${token}`, { method: 'POST', body })
      const d = (await r.json().catch(() => null)) as { ok?: boolean; message?: string } | null
      setState(d?.ok ? { busy: false } : { busy: false, error: d?.message ?? 'That did not save. Try again.' })
      if (d?.ok) router.refresh()
    } catch { setState({ busy: false, error: 'We could not reach the site. Check your connection and try again.' }) }
  }
  return (
    <form onSubmit={(e) => void send(e)} className={className}>
      <input type="hidden" name="what" value={what} />
      {children}
      <button type="submit" disabled={state.busy} className={btn}>{state.busy ? 'Saving' : label}</button>
      {state.error && <p role="alert" className="text-sm font-semibold text-red-700">{state.error}</p>}
    </form>
  )
}
