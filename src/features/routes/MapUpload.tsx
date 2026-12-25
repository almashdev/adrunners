'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { UploadStatus, useUpload } from '@/features/uploads/useUpload'
import { Said } from '@almash/kit/ui/said'

/** The map of a route: upload, replace or take off. The server reads the real type from the bytes. */
export function MapUpload({ id, has }: { id: string; has: boolean }) {
  const router = useRouter()
  const up = useUpload()
  const [done, setDone] = useState('')
  function post(file?: File) {
    const body = new FormData()
    body.set('id', id)
    if (file) body.set('file', file); else body.set('remove', '1')
    setDone(file ? 'Map saved.' : 'Map taken off.')
    void up.send('/api/route-map', body, 'route map', (a) => { if (a.ok || a.retried) router.refresh() })
  }
  return (
    <div>
      <label className="text-xs font-semibold uppercase tracking-wide text-mid" htmlFor="route-map">Map (PNG, JPEG or PDF, up to 15 MB)</label>
      <input id="route-map" type="file" accept="image/png,image/jpeg,application/pdf" disabled={up.busy} onChange={(e) => { const f = e.target.files?.[0]; if (f) post(f); e.target.value = '' }} className="mt-1 block w-full text-sm text-black file:mr-3 file:min-h-[44px] file:rounded-lg file:border-0 file:bg-brand-dark file:px-4 file:font-semibold file:text-white" />
      {has && <p className="mt-2 flex flex-wrap items-center gap-4 text-sm"><a href={`/api/route-file/map/${id}`} target="_blank" rel="noopener" className="inline-flex min-h-11 items-center font-semibold text-brand-dark underline underline-offset-2">Open the map</a><button type="button" disabled={up.busy} title={up.busy ? 'One moment: this is still working.' : undefined} onClick={() => post()} className="min-h-11 font-semibold text-black underline underline-offset-2">Take it off</button></p>}
      <UploadStatus upload={up} word="Saving" />
      {up.answer?.ok && <Said text={done} at={up.answer} className="mt-1 text-sm text-mid" />}
    </div>
  )
}
