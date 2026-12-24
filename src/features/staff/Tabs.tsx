'use client'

import type { KeyboardEvent, ReactNode } from 'react'
import { usePathname, useSearchParams } from 'next/navigation'

/** Parts of one page behind tabs. The open one is in the address (?tab=), so a link from the desk lands on the right part;
 *  every part stays in the page, only hidden, so a half-typed form is kept. */
export function Tabs({ tabs, label, guide }: { tabs: Array<{ id: string; label: string; dot?: boolean; panel: ReactNode }>; label: string; guide?: string }) {
  const path = usePathname(), q = useSearchParams()
  const on = tabs.some((t) => t.id === q.get('tab')) ? q.get('tab')! : tabs[0]!.id
  const show = (id: string) => { const n = new URLSearchParams(q); n.set('tab', id); window.history.replaceState(null, '', `${path}?${n}`) }
  const key = (e: KeyboardEvent<HTMLDivElement>) => {
    const i = tabs.findIndex((t) => t.id === on), to = e.key === 'ArrowRight' ? i + 1 : e.key === 'ArrowLeft' ? i - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? tabs.length - 1 : null
    if (to === null) return
    e.preventDefault()
    const t = tabs[(to + tabs.length) % tabs.length]!
    show(t.id); document.getElementById(`tab-${t.id}`)?.focus()
  }
  return (
    <div>
      <div role="tablist" aria-label={label} onKeyDown={key} className="-mx-4 mb-4 flex gap-1 overflow-x-auto border-b border-border px-4 sm:mx-0 sm:px-0">
        {tabs.map((t) => (
          <button key={t.id} id={`tab-${t.id}`} type="button" role="tab" aria-selected={t.id === on} aria-controls={`panel-${t.id}`} tabIndex={t.id === on ? 0 : -1} data-guide={guide ? `${guide}-${t.id}` : undefined} onClick={() => show(t.id)}
            className={`inline-flex min-h-[44px] shrink-0 items-center gap-1.5 whitespace-nowrap border-b-2 px-3 text-sm font-semibold ${t.id === on ? 'border-brand-dark text-black' : 'border-transparent text-mid hover:text-black'}`}>{t.label}{t.dot && <span className="size-2 rounded-full bg-brand-dark"><span className="sr-only">Next step is here</span></span>}</button>))}
      </div>
      {tabs.map((t) => <div key={t.id} id={`panel-${t.id}`} role="tabpanel" aria-labelledby={`tab-${t.id}`} hidden={t.id !== on} className="space-y-5">{t.panel}</div>)}
    </div>
  )
}
