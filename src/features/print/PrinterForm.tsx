'use client'

import { useRouter } from 'next/navigation'
import { type FormEvent, type ReactNode } from 'react'
import { UploadStatus, useUpload } from '@/features/uploads/useUpload'

const btn = 'inline-flex min-h-[48px] items-center justify-center rounded-xl bg-brand-dark px-6 font-semibold text-white hover:bg-brand-deep disabled:opacity-60'
/** One form of the printer's page: sent to /api/print-job, a refusal is shown in plain words and what was typed stays. */
export function PrinterForm({ token, what, label, children, className = 'space-y-4' }: { token: string; what: string; label: string; children?: ReactNode; className?: string }) {
  const router = useRouter()
  const up = useUpload()
  function send(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    // one form for every answer of the printer; some carry a photo of the boxes
    void up.send(`/api/print-job/${token}`, new FormData(e.currentTarget), 'print job', (a) => { if (a.ok || a.retried) router.refresh() })
  }
  return (
    <form onSubmit={send} className={className}>
      <input type="hidden" name="what" value={what} />
      {children}
      <button type="submit" disabled={up.busy} className={btn}>{up.busy ? 'Saving' : label}</button>
      <UploadStatus upload={up} word="Saving" />
    </form>
  )
}
