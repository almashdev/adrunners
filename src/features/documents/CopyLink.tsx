'use client'

import { useState } from 'react'
import { sbtn2, sinput } from '@/features/staff/styles'
import { post } from './post'

/** Makes a private link for the signer and copies it. The link shows too, for a browser that does not allow copying. */
export function CopyLink({ id }: { id: string }) {
  const [s, setS] = useState<{ busy?: boolean; url?: string; message?: string; bad?: boolean }>({})
  async function copy() {
    setS({ busy: true })
    const r = await post<{ url: string }>(`/api/staff/sign-doc/${id}`, { what: 'link' })
    if (!r.ok) return setS({ message: r.message, bad: true })
    const done = await navigator.clipboard.writeText(r.url).then(() => true, () => false)
    setS({ url: r.url, message: done ? 'Copied. Give it to the signer only: it opens their page.' : 'Copy the link below. Give it to the signer only: it opens their page.' })
  }
  return (
    <div className="min-w-0 space-y-2">
      <button type="button" onClick={() => void copy()} disabled={s.busy} title={s.busy ? 'One moment: this is still working.' : undefined} className={`${sbtn2} min-h-[44px]`}>{s.busy ? 'Copying' : 'Copy the link'}</button>
      {s.message && <p role={s.bad ? 'alert' : 'status'} className={`text-sm ${s.bad ? 'font-semibold text-red-700' : 'text-mid'}`}>{s.message}</p>}
      {s.url && <input readOnly value={s.url} aria-label="Private link" data-testid="doc-link" onFocus={(e) => e.target.select()} className={`${sinput} min-h-[44px]`} />}
    </div>
  )
}
