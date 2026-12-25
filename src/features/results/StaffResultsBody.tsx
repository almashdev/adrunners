'use client'

import { useState } from 'react'
import type { Results } from './model'
import { PageEditor } from './PageEditor'
import { CodeCard, NumbersCard } from './ResultsSection'

const STATE: Record<string, string> = { draft: 'Draft', review: 'Waiting for your check', live: 'Live', off: 'Taken down' }
export function StaffResultsBody({ id, first, today, canEdit }: { id: string; first: Results; today: string; canEdit: boolean }) {
  const [r, setR] = useState(first), who = { booking: id }, [open, setOpen] = useState(first.page?.status === 'review' || !!first.page?.waiting)
  return (
    <div className="space-y-5">
      <div className="grid items-start gap-5 xl:grid-cols-2"><NumbersCard r={r} today={today} />
        {canEdit ? <CodeCard who={who} r={r} onChange={setR} /> : <p className="text-sm text-mid">The QR code leads to {r.target === 'page' ? 'their campaign page' : r.url ?? 'nowhere yet'}.</p>}</div>
      {r.landing_on && canEdit && <div className="rounded-2xl border border-border p-5" data-testid="staff-page">
        <div className="flex flex-wrap items-center justify-between gap-3"><p className="text-base text-black"><strong>Campaign page:</strong> {r.page ? (r.page.waiting ? 'Live, with changes to check' : STATE[r.page.status]) : r.landing_asked ? 'asked for, not written yet' : 'none'}</p>
          <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="inline-flex min-h-[44px] items-center rounded-xl border border-border bg-white px-4 text-sm font-semibold text-black hover:border-mid">{open ? 'Close' : r.page?.status === 'review' || r.page?.waiting ? 'Check the page' : r.page ? 'Edit' : 'Write it for them'}</button></div>
        {open && <div className="mt-5"><PageEditor staff who={who} data={r} onChange={setR} /></div>}
      </div>}
    </div>
  )
}
