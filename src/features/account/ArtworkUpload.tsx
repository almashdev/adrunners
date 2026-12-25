'use client'

import { useRouter } from 'next/navigation'
import { useRef } from 'react'
import { Said } from '@almash/kit/ui/said'
import { UploadStatus, useUpload } from '@/features/uploads/useUpload'

// One artwork upload control, used on the account page and on the staff booking page. The server reads the file's
// real type from its bytes; the checks here only save a wasted upload.
const TYPES = ['image/png', 'image/jpeg', 'application/pdf']
export function ArtworkUpload({ bookingId, maxMb, compact = false }: { bookingId: string; maxMb: number; compact?: boolean }) {
  const router = useRouter()
  const input = useRef<HTMLInputElement>(null)
  const up = useUpload()
  const id = `art-${bookingId}`
  function send(file: File | undefined) {
    if (!file) return
    if (!TYPES.includes(file.type)) return up.refuse('That file type is not accepted. Upload a PNG, a JPEG or a PDF.')
    if (file.size > maxMb * 1024 * 1024) return up.refuse(`The file is larger than ${maxMb} MB.`)
    const body = new FormData()
    body.set('booking_id', bookingId); body.set('file', file)
    void up.send('/api/artwork', body, 'artwork', (a) => { if (a.ok) { if (input.current) input.current.value = ''; router.refresh() } })
  }
  return (
    <div className={compact ? '' : 'rounded-xl border border-dashed border-border bg-white p-4'}>
      <label htmlFor={id} className="block text-sm font-semibold text-black">Upload artwork</label>
      <p id={`${id}-hint`} className="mb-2 text-xs text-mid">PNG, JPEG or PDF, up to {maxMb} MB.</p>
      <input ref={input} id={id} type="file" accept=".png,.jpg,.jpeg,.pdf,image/png,image/jpeg,application/pdf" aria-describedby={`${id}-hint`} disabled={up.busy}
        onChange={(e) => send(e.target.files?.[0])} className="block w-full text-sm text-black file:mr-3 file:min-h-[44px] file:rounded-lg file:border-0 file:bg-brand-dark file:px-4 file:font-semibold file:text-white" />
      <UploadStatus upload={up} />
      {up.answer?.ok && <Said text="Uploaded. Thank you." at={up.answer} className="mt-2 text-sm font-medium text-emerald-800" />}
    </div>
  )
}

