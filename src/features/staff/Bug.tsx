'use client'

import { usePathname } from 'next/navigation'
import { useState } from 'react'
import { Act, sbtn2, sinput } from './Act'

/** "Report a problem" at the foot of every staff page. The report carries the page it was sent from. */
export function BugButton() {
  const path = usePathname()
  const [open, setOpen] = useState(false)
  if (!open) return <button type="button" onClick={() => setOpen(true)} className={sbtn2}>Report a problem</button>
  return (
    <section aria-label="Report a problem" className="max-w-xl rounded-xl border border-border bg-white p-4">
      <Act action="bug_report" hidden={{ page: path }} label="Send report" className="space-y-2">
        <label htmlFor="bug-body" className="text-sm font-semibold text-black">What went wrong on this page?</label>
        <textarea id="bug-body" name="body" rows={3} maxLength={4000} required className={`${sinput} py-2`} placeholder="What you did, what you expected, what happened" />
      </Act>
      <button type="button" onClick={() => setOpen(false)} className="mt-2 text-sm text-mid underline">Close</button>
    </section>
  )
}
