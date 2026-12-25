'use client'

import { useRouter } from 'next/navigation'
import { useRef, useState } from 'react'
import { UploadStatus, useUpload } from '@/features/uploads/useUpload'
import { sinput } from '@/features/staff/styles'
import { Said } from '@almash/kit/ui/said'

// Settings, Areas: upload, replace or take off an area's coverage map. The server reads the real type from the bytes;
// the checks here only save a wasted upload.
const TYPES = ['image/png', 'image/jpeg', 'application/pdf']
export function AreaMapUpload({ areaId, slug, name, hasMap, label }: { areaId: string; slug: string; name: string; hasMap: boolean; label: string | null }) {
  const router = useRouter()
  const input = useRef<HTMLInputElement>(null)
  const caption = useRef<HTMLInputElement>(null)
  const up = useUpload()
  const [done, setDone] = useState('')
  const id = `map-${areaId}`
  function post(body: FormData, words: string) {
    setDone(words)
    void up.send('/api/area-map', body, 'area map', (a) => { if (a.ok) { if (input.current) input.current.value = '' } if (a.ok || a.retried) router.refresh() })
  }
  function send(file: File | undefined) {
    if (!file) return
    if (!TYPES.includes(file.type)) return up.refuse('That file type is not accepted. Upload a PNG, a JPEG or a PDF.')
    if (file.size > 15 * 1024 * 1024) return up.refuse('The file is larger than 15 MB.')
    const body = new FormData()
    body.set('area_id', areaId); body.set('label', caption.current?.value ?? ''); body.set('file', file)
    post(body, 'Map saved. It shows on the area page now.')
  }
  function remove() {
    const body = new FormData()
    body.set('area_id', areaId); body.set('remove', '1')
    post(body, 'Map taken off the area page.')
  }
  return (
    <div className="mt-2 rounded-xl border border-dashed border-border bg-white p-3">
      <p className="text-xs font-semibold uppercase tracking-wide text-mid">{name}: coverage map</p>
      <p id={`${id}-hint`} className="mb-2 text-xs text-mid">
        {hasMap ? <>Shown on <a className="underline underline-offset-2" href={`/areas/${slug}`} target="_blank" rel="noopener">the area page</a>. A new file replaces it.</> : 'None yet.'} PNG, JPEG or PDF, up to 15 MB.
      </p>
      <div className="grid items-end gap-2 md:grid-cols-[2fr_2fr_auto]">
        <div><label className="text-xs font-semibold uppercase tracking-wide text-mid" htmlFor={`${id}-label`}>Caption</label>
          <input ref={caption} id={`${id}-label`} defaultValue={label ?? ''} maxLength={120} placeholder={`Streets our ${name} runs cover`} className={`mt-1 ${sinput}`} /></div>
        <div><label className="text-xs font-semibold uppercase tracking-wide text-mid" htmlFor={id}>File</label>
          <input ref={input} id={id} type="file" accept=".png,.jpg,.jpeg,.pdf,image/png,image/jpeg,application/pdf" aria-describedby={`${id}-hint`} disabled={up.busy}
            onChange={(e) => send(e.target.files?.[0])} className="mt-1 block w-full text-sm text-black file:mr-3 file:min-h-[44px] file:rounded-lg file:border-0 file:bg-brand-dark file:px-4 file:font-semibold file:text-white" /></div>
        {hasMap && <button type="button" onClick={remove} disabled={up.busy} title={up.busy ? 'One moment: this is still working.' : undefined} className="min-h-[44px] rounded-lg border border-border px-4 text-sm font-semibold text-black hover:bg-cream">Take off</button>}
      </div>
      <UploadStatus upload={up} word="Saving" />
      {up.answer?.ok && <Said text={done} at={up.answer} className="mt-2 text-sm font-medium text-emerald-800" />}
    </div>
  )
}
