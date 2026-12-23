'use client'

import { useRouter } from 'next/navigation'
import { useRef, useState } from 'react'
import { Said } from '@almash/kit/ui/said'

// One artwork upload control, used on the account page and on the staff booking page. The server reads the file's
// real type from its bytes; the checks here only save a wasted upload.
const TYPES = ['image/png', 'image/jpeg', 'application/pdf']
export function ArtworkUpload({ bookingId, maxMb, compact = false }: { bookingId: string; maxMb: number; compact?: boolean }) {
  const router = useRouter()
  const input = useRef<HTMLInputElement>(null)
  const [state, setState] = useState<{ busy: boolean; ok?: boolean; message?: string }>({ busy: false })
  const id = `art-${bookingId}`
  async function send(file: File | undefined) {
    if (!file) return
    if (!TYPES.includes(file.type)) return setState({ busy: false, ok: false, message: 'That file type is not accepted. Upload a PNG, a JPEG or a PDF.' })
    if (file.size > maxMb * 1024 * 1024) return setState({ busy: false, ok: false, message: `The file is larger than ${maxMb} MB.` })
    setState({ busy: true })
    const body = new FormData()
    body.set('booking_id', bookingId); body.set('file', file)
    try {
      const r = await fetch('/api/artwork', { method: 'POST', body })
      const d = (await r.json().catch(() => null)) as { ok?: boolean; message?: string } | null
      setState({ busy: false, ok: !!d?.ok, message: d?.ok ? 'Uploaded. Thank you.' : d?.message ?? 'The upload did not finish. Try again.' })
      if (d?.ok) { if (input.current) input.current.value = ''; router.refresh() }
    } catch { setState({ busy: false, ok: false, message: 'We could not reach the site. Check your connection and try again.' }) }
  }
  return (
    <div className={compact ? '' : 'rounded-xl border border-dashed border-border bg-white p-4'}>
      <label htmlFor={id} className="block text-sm font-semibold text-black">Upload artwork</label>
      <p id={`${id}-hint`} className="mb-2 text-xs text-mid">PNG, JPEG or PDF, up to {maxMb} MB.</p>
      <input ref={input} id={id} type="file" accept=".png,.jpg,.jpeg,.pdf,image/png,image/jpeg,application/pdf" aria-describedby={`${id}-hint`} disabled={state.busy}
        onChange={(e) => void send(e.target.files?.[0])} className="block w-full text-sm text-black file:mr-3 file:min-h-[44px] file:rounded-lg file:border-0 file:bg-brand-dark file:px-4 file:font-semibold file:text-white" />
      {state.busy && <p role="status" className="mt-2 text-sm text-mid">Uploading</p>}
      {state.ok ? <Said text={state.message} at={state} className="mt-2 text-sm font-medium text-emerald-800" /> : state.message && <p role="alert" className="mt-2 text-sm font-semibold text-red-700">{state.message}</p>}
    </div>
  )
}

