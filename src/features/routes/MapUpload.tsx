'use client'

import { MultiPhoto } from '@almash/kit/uploads/picker'
import { useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import { ARTWORK_ACCEPT, staffUploads } from '@/features/uploads/queue'
import { UploadStatus, useUpload } from '@/features/uploads/useUpload'
import { Said } from '@almash/kit/ui/said'

/** The map of a route: upload, replace or take off. One map, sent while the person carries on; the server reads the real type from the bytes. */
export function MapUpload({ id, has }: { id: string; has: boolean }) {
  const router = useRouter()
  const up = useUpload()
  const group = `route-map:${id}`
  const [done, setDone] = useState({ text: '', n: 0 })
  useEffect(() => staffUploads.onSaved((g) => { if (g === group) setDone((d) => ({ text: 'Map saved.', n: d.n + 1 })) }), [group])
  function remove() {
    staffUploads.clear(group)   // a map still on its way does not come back after it was taken off
    const body = new FormData()
    body.set('id', id); body.set('remove', '1')
    void up.send('/api/route-map', body, 'route map', (a) => { if (a.ok) setDone((d) => ({ text: 'Map taken off.', n: d.n + 1 })); if (a.ok || a.retried) router.refresh() })
  }
  return (
    <div>
      <MultiPhoto box={staffUploads} group={group} sender="routeMap" args={{ id }} label="Map (PNG, JPEG or PDF, up to 15 MB)"
        accept={ARTWORK_ACCEPT} max={1} maxMb={15} shrink={false} camera={false} chooseLabel="Choose a file" alone testId="route-map" />
      {has && <p className="mt-2 flex flex-wrap items-center gap-4 text-sm"><a href={`/api/route-file/map/${id}`} target="_blank" rel="noopener" className="inline-flex min-h-11 items-center font-semibold text-brand-dark underline underline-offset-2">Open the map</a><button type="button" disabled={up.busy} title={up.busy ? 'One moment: this is still working.' : undefined} onClick={remove} className="min-h-11 font-semibold text-black underline underline-offset-2">Take it off</button></p>}
      <UploadStatus upload={up} word="Saving" />
      {done.text && <Said text={done.text} at={done.n} className="mt-1 text-sm text-mid" />}
    </div>
  )
}
