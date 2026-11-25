'use client'

import { usePathname, useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import { BugOverPopup } from '@almash/kit/ui/bug-over-popup'
import { Act, sbtn2, sinput } from './Act'

/** "Report a problem" at the foot of every staff page. The report carries the page it was sent from. */
export function BugButton() {
  const path = usePathname()
  const [open, setOpen] = useState(false)
  const [popup, setPopup] = useState('')
  const router = useRouter()
  // sent here from Report a problem above an open pop-up (?bug=1): the form opens with the pop-up it was over
  useEffect(() => {
    const q = new URLSearchParams(location.search)
    if (!q.has('bug')) return
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setOpen(true); setPopup((q.get('popup') ?? '').slice(0, 400))
    document.getElementById('bug-body')?.scrollIntoView({ block: 'center' })
  }, [])
  const float = <BugOverPopup trigger="[data-bug-report-link]" label="Report a problem" onOpen={(f) => { setOpen(true); setPopup(f.popup); router.push(`${path}?bug=1`) }} />
  if (!open) return <>{float}<button type="button" onClick={() => setOpen(true)} className={sbtn2} data-bug-report-link data-guide="problem-open">Report a problem</button></>
  return (
    <section aria-label="Report a problem" className="max-w-xl rounded-xl border border-border bg-white p-4">
      <Act action="bug_report" guide="problem-send" hidden={{ page: path }} label="Send report" className="space-y-2">
        <label htmlFor="bug-body" className="text-sm font-semibold text-black">What went wrong on this page?</label>
        <textarea id="bug-body" name="body" data-guide="problem-body" rows={3} maxLength={4000} required className={`${sinput} py-2`} placeholder="What you did, what you expected, what happened" defaultValue={popup ? `\n\nOpen when it happened: ${popup}` : undefined} />
      </Act>
      <button type="button" onClick={() => setOpen(false)} className="mt-2 text-sm text-mid underline">Close</button>
    </section>
  )
}
