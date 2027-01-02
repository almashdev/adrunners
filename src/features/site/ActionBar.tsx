'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect, useState } from 'react'
import { calendarDay } from '@/lib/clock'
import { nextRun, requestHref } from '@/features/request/quick'
import { useSite } from './SiteContext'
import { Arrow } from './Parts'

// The next open run and one button at the foot of a phone, once the page has been read a little. It steps aside while a
// form or a closing call is on the screen (data-noabar), and never shows where someone is asking, paying or signed in.
// While it is up, globals.css lifts the chat, the game and the cookie bar above it.
const QUIET = /^\/(request|pay|invoice|gift-cards|my-request|my-partner|my-statement|account|sign-in|sign-up|reset-password|auth|unsubscribe|review|notifications|contact|design|deliver|c|partners|careers|privacy|terms|cancellation)(\/|$)/
export function ActionBar() {
  const { site } = useSite()
  const path = usePathname() ?? '/'
  const [far, setFar] = useState(false)
  const [near, setNear] = useState(0)
  const quiet = QUIET.test(path)
  useEffect(() => {
    if (quiet) return
    const onScroll = () => setFar(window.scrollY > 520)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    const shown = new Set<Element>()
    const o = new IntersectionObserver((all) => { for (const e of all) if (e.isIntersecting) shown.add(e.target); else shown.delete(e.target); setNear(shown.size) })
    document.querySelectorAll('[data-noabar], footer').forEach((el) => o.observe(el))
    return () => { window.removeEventListener('scroll', onScroll); o.disconnect(); setNear(0) }
  }, [path, quiet])
  if (quiet) return null
  const here = site.areas.find((a) => path.endsWith(`/${a.slug}`))
  const best = here ?? [...site.areas].filter((a) => nextRun(a)).sort((a, b) => nextRun(a)!.run_date.localeCompare(nextRun(b)!.run_date))[0]
  const run = nextRun(best)
  const on = far && near === 0
  return (
    <div className="abar" data-on={on || undefined} aria-hidden={!on} inert={!on} data-testid="action-bar">
      <p className="min-w-0 flex-1 text-sm leading-tight text-white/75"><span className="block truncate font-semibold text-white">{run ? `Next run ${calendarDay(run.run_date).replace(/, \d+$/, '')}` : 'Pick your area'}</span>{run && best ? <span className="block truncate">{best.name}, {run.open_slots} slots left</span> : 'See open dates'}</p>
      <Link href={requestHref({ area: best?.slug, run: run?.id })} className="btn btn--primary btn--sm group inline-flex min-h-[48px] min-w-0 items-center gap-2 rounded-xl bg-brand-dark px-5 font-semibold text-white">Request a slot<Arrow /></Link>
    </div>
  )
}
