'use client'

import { useRouter } from 'next/navigation'
import { MultiPhoto } from '@almash/kit/uploads/picker'
import { staffUploads } from '@/features/uploads/queue'
import { UploadStatus, useUpload } from '@/features/uploads/useUpload'
import { Act } from './Act'
import { PHOTO_ASK } from './runs-view'

export interface RunPhotoSet { have: number; need: number; missing: number; open: boolean; max: number; list: Array<{ id: string; at: string; by: string | null; shared: boolean }> }

/** Delivery photos of the doors that have no route: staff add the ones the distributor sent, and pick what advertisers see. */
export function RunPhotos({ runId, photos, when }: { runId: string; photos: RunPhotoSet; when: Record<string, string> }) {
  const router = useRouter()
  const up = useUpload()
  function remove(id: string) {
    if (!window.confirm('Remove this photo for good?')) return
    const body = new FormData()
    body.set('id', id); body.set('remove', '1')
    void up.send('/api/run-photo', body, 'run photo', (a) => { if (a.ok || a.retried) router.refresh() })
  }
  return (
    <div data-testid="run-photos">
      {photos.missing > 0 ? <p className="mb-3 text-sm font-semibold text-amber-900" data-testid="photos-missing">{PHOTO_ASK(photos.missing)}. Ask the distributor for them.</p>
        : <p className="mb-3 text-sm text-mid">A route brings its own photos. Add photos here for doors that have no route.</p>}
      <MultiPhoto box={staffUploads} group={`run-photo:${runId}`} sender="runPhoto" args={{ run_id: runId }} label="Add photos" hint="Pick as many as you like. You can open another page while they send." max={photos.max} already={photos.have} alone chooseLabel="Choose photos" maxMb={15} testId="run-photo" />
      {photos.list.length > 0 && <>
        <p className="mb-3 mt-4 text-sm text-mid">The advertisers see only the photos you pick. Nothing is blurred: do not pick one where a house number, a face or a licence plate can be read.</p>
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3" data-testid="run-photo-grid">{photos.list.map((p) => (
          <li key={p.id} className={`rounded-xl border p-2 ${p.shared ? 'border-brand-dark bg-brand-light' : 'border-border'}`}>
            <a href={`/api/route-file/run/${p.id}`} target="_blank" rel="noopener">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`/api/route-file/run/${p.id}?s=1`} alt={`Delivery photo added ${when[p.id]}`} loading="lazy" className="aspect-square w-full rounded-lg object-cover" /></a>
            <p className="mt-1 text-xs text-mid">{when[p.id]}{p.by ? `, by ${p.by}` : ''}</p>
            <Act action="run_photo_share" hidden={{ id: p.id, on: p.shared ? 'false' : 'true' }} label={p.shared ? 'Shown: hide it' : 'Show to advertisers'} quiet className="mt-1 [&_button]:w-full [&_button]:px-2" />
            <button type="button" onClick={() => remove(p.id)} disabled={up.busy} title={up.busy ? 'One moment: this is still working.' : undefined} className="mt-1 min-h-11 w-full text-sm font-semibold text-black underline underline-offset-2">Remove</button>
          </li>))}</ul></>}
      <UploadStatus upload={up} word="Removing" />
    </div>
  )
}
