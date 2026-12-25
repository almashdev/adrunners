'use client'

import { useEffect, useState } from 'react'
import { MultiPhoto } from '@almash/kit/uploads/picker'
import { Said } from '@almash/kit/ui/said'
import { ARTWORK_ACCEPT, ARTWORK_MOST, staffUploads, uploads } from '@/features/uploads/queue'

// Artwork for one slot booking, on the account page and on the staff booking page: several files from one pick, sent while the
// person carries on. The server reads each file's real type from its bytes; the checks here only save a wasted upload. The
// files go as they are: print needs every pixel.
export function ArtworkUpload({ bookingId, maxMb, staff = false }: { bookingId: string; maxMb: number; staff?: boolean }) {
  const box = staff ? staffUploads : uploads
  const group = `artwork:${bookingId}`
  const [saved, setSaved] = useState(0)
  useEffect(() => box.onSaved((g) => { if (g === group) setSaved((n) => n + 1) }), [box, group])
  return (
    <div className={staff ? '' : 'rounded-xl border border-dashed border-border bg-white p-4'}>
      <MultiPhoto box={box} group={group} sender="artwork" args={{ booking_id: bookingId }} label="Upload artwork" hint={`PNG, JPEG or PDF, up to ${maxMb} MB each. Choose several at once.`}
        accept={ARTWORK_ACCEPT} max={ARTWORK_MOST} maxMb={maxMb} shrink={false} camera={false} alone testId="artwork" />
      {saved > 0 && <Said text="Uploaded. Thank you." at={saved} className="mt-2 text-sm font-medium text-emerald-800" />}
    </div>
  )
}
