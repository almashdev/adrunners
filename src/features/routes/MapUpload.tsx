'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { Said } from '@almash/kit/ui/said'

/** The map of a route: upload, replace or take off. The server reads the real type from the bytes. */
export function MapUpload({ id, has }: { id: string; has: boolean }) {
  const router = useRouter()
  const [s, setS] = useState<{ busy: boolean; ok?: boolean; message?: string }>({ busy: false })
  async function post(file?: File) {
    const body = new FormData()
    body.set('id', id)
    if (file) body.set('file', file); else body.set('remove', '1')
    setS({ busy: true })
    try {
      const r = await fetch('/api/route-map', { method: 'POST', body }), d = (await r.json().catch(() => null)) as { ok?: boolean; message?: string } | null
      setS({ busy: false, ok: !!d?.ok, message: d?.ok ? (file ? 'Map saved.' : 'Map taken off.') : d?.message ?? 'That did not finish. Try again.' })
      if (d?.ok) router.refresh()
    } catch { setS({ busy: false, ok: false, message: 'We could not reach the site. Check your connection and try again.' }) }
  }
  return (
    <div>
      <label className="text-xs font-semibold uppercase tracking-wide text-mid" htmlFor="route-map">Map (PNG, JPEG or PDF, up to 15 MB)</label>
      <input id="route-map" type="file" accept="image/png,image/jpeg,application/pdf" disabled={s.busy} onChange={(e) => { const f = e.target.files?.[0]; if (f) void post(f); e.target.value = '' }} className="mt-1 block w-full text-sm text-black file:mr-3 file:min-h-[44px] file:rounded-lg file:border-0 file:bg-brand-dark file:px-4 file:font-semibold file:text-white" />
      {has && <p className="mt-2 flex flex-wrap items-center gap-4 text-sm"><a href={`/api/route-file/map/${id}`} target="_blank" rel="noopener" className="inline-flex min-h-11 items-center font-semibold text-brand-dark underline underline-offset-2">Open the map</a><button type="button" disabled={s.busy} title={s.busy ? 'One moment: this is still working.' : undefined} onClick={() => { void post() }} className="min-h-11 font-semibold text-black underline underline-offset-2">Take it off</button></p>}
      {s.busy && <p role="status" className="mt-1 text-sm text-mid">Saving</p>}
      {s.ok ? <Said text={s.message} at={s} className="mt-1 text-sm text-mid" /> : s.message && <p role="alert" className="mt-1 text-sm font-semibold text-red-700">{s.message}</p>}
    </div>
  )
}
