'use client'

import { MultiPhoto } from '@almash/kit/uploads/picker'
import { useRouter } from 'next/navigation'
import { useEffect } from 'react'
import { ARTWORK_ACCEPT, staffUploads } from '@/features/uploads/queue'

/** The receipt of one expense, sent while the person carries on. The server reads the real type from the bytes. */
export function ReceiptUpload({ id, has }: { id: string; has: boolean }) {
  const router = useRouter(), group = `receipt:${id}`
  useEffect(() => staffUploads.onSaved((g) => { if (g === group) router.refresh() }), [group, router])
  return <MultiPhoto box={staffUploads} group={group} sender="receipt" args={{ id }} label={has ? 'Another receipt (it replaces this one)' : 'Receipt (PNG, JPEG or PDF, up to 15 MB)'} accept={ARTWORK_ACCEPT} max={1} maxMb={15} shrink={false} chooseLabel="Choose a file" alone testId="receipt" />
}
