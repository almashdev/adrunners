'use client'

import { useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import { MultiPhoto } from '@almash/kit/uploads/picker'
import { ARTWORK_ACCEPT, staffUploads } from '@/features/uploads/queue'
import { UploadStatus, useUpload } from '@/features/uploads/useUpload'
import { sinput } from '@/features/staff/styles'
import { Said } from '@almash/kit/ui/said'

// Settings, Areas: upload, replace or take off an area's coverage map. One map an area, sent while the Admin carries on. The
// server reads the real type from the bytes; the checks here only save a wasted upload.
export function AreaMapUpload({ areaId, slug, name, hasMap, label }: { areaId: string; slug: string; name: string; hasMap: boolean; label: string | null }) {
  const router = useRouter()
  const [caption, setCaption] = useState(label ?? '')
  const up = useUpload()
  const [done, setDone] = useState({ text: '', n: 0 })
  const id = `map-${areaId}`
  const group = `area-map:${areaId}`
  useEffect(() => staffUploads.onSaved((g) => { if (g === group) setDone((d) => ({ text: 'Map saved. It shows on the area page now.', n: d.n + 1 })) }), [group])
  function remove() {
    staffUploads.clear(group)   // a map still on its way does not come back after it was taken off
    setDone((d) => ({ text: '', n: d.n }))
    const body = new FormData()
    body.set('area_id', areaId); body.set('remove', '1')
    void up.send('/api/area-map', body, 'area map', (a) => { if (a.ok) setDone((d) => ({ text: 'Map taken off the area page.', n: d.n + 1 })); if (a.ok || a.retried) router.refresh() })
  }
  return (
    <div className="mt-2 rounded-xl border border-dashed border-border bg-white p-3">
      <p className="text-xs font-semibold uppercase tracking-wide text-mid">{name}: coverage map</p>
      <p className="mb-2 text-xs text-mid">
        {hasMap ? <>Shown on <a className="underline underline-offset-2" href={`/areas/${slug}`} target="_blank" rel="noopener">the area page</a>. A new file replaces it.</> : 'None yet.'}
      </p>
      <label className="text-xs font-semibold uppercase tracking-wide text-mid" htmlFor={`${id}-label`}>Caption</label>
      <input value={caption} onChange={(e) => setCaption(e.target.value)} id={`${id}-label`} maxLength={120} placeholder={`Streets our ${name} runs cover`} className={`mt-1 ${sinput}`} />
      <div className="mt-3 flex flex-wrap items-end gap-3">
        <MultiPhoto box={staffUploads} group={group} sender="areaMap" args={{ area_id: areaId, label: caption }} label="File" hint="PNG, JPEG or PDF, up to 15 MB. The caption goes with it."
          accept={ARTWORK_ACCEPT} max={1} maxMb={15} shrink={false} camera={false} chooseLabel="Choose a file" alone testId={`area-map-${slug}`} />
        {hasMap && <button type="button" onClick={remove} disabled={up.busy} title={up.busy ? 'One moment: this is still working.' : undefined} className="min-h-[44px] rounded-lg border border-border px-4 text-sm font-semibold text-black hover:bg-cream">Take off</button>}
      </div>
      <UploadStatus upload={up} word="Saving" />
      {done.text && <Said text={done.text} at={done.n} className="mt-2 text-sm font-medium text-emerald-800" />}
    </div>
  )
}
