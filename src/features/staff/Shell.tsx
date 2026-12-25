'use client'

import { useEffect, useRef, useState, type ReactNode } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { ChevronDown, CircleDollarSign, FolderOpen, Menu, Settings, Sun, TrendingUp, Truck, Users, X, type LucideIcon } from 'lucide-react'
import { countText, currentHref, type GroupId, type NavGroup } from './nav'
import { Jump } from './Jump'

const ICON: Record<GroupId, LucideIcon> = { today: Sun, sales: Users, runs: Truck, money: CircleDollarSign, growth: TrendingUp, records: FolderOpen, settings: Settings }
const Count = ({ n }: { n: number }) => (n > 0 ? <span className="ml-auto rounded-full bg-brand-dark px-2 py-0.5 text-xs font-bold text-white">{countText(n)}<span className="sr-only"> waiting</span></span> : null)

/** The staff frame. A computer shows the groups in a side bar; a phone shows them in a sheet behind the Menu button. One
 *  list of links for both, so nothing is in the page twice. The tools sit in the top bar, and at the foot on a phone. */
export function Shell({ groups, roleLabel, tools, children }: { groups: NavGroup[]; roleLabel: string; tools: ReactNode; children: ReactNode }) {
  const path = usePathname()
  const here = currentHref(path, groups.flatMap((g) => g.items))
  const mine = groups.find((g) => g.items.some((i) => i.href === here))?.id ?? 'today'
  const [open, setOpen] = useState<string | null>(mine)
  const [sheet, setSheet] = useState(false)
  const [at, setAt] = useState(path)
  const button = useRef<HTMLButtonElement>(null)
  // a new page closes the sheet and opens its own group (set while rendering, so no frame shows the old state)
  if (at !== path) { setAt(path); setSheet(false); setOpen(mine) }
  useEffect(() => {
    if (!sheet) return
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { setSheet(false); button.current?.focus() } }
    const was = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    window.addEventListener('keydown', key)
    return () => { document.body.style.overflow = was; window.removeEventListener('keydown', key) }
  }, [sheet])
  return (
    <div className="min-h-dvh bg-cream lg:grid lg:grid-cols-[240px_minmax(0,1fr)]">
      <header className="sticky top-0 z-40 bg-black text-white lg:h-dvh lg:overflow-y-auto">
        <div className="flex items-center gap-2 px-3 py-2 lg:flex-col lg:items-stretch lg:gap-4 lg:px-3 lg:pt-5">
          <Link href="/staff" className="inline-flex min-h-[44px] shrink-0 items-center gap-1 whitespace-nowrap px-1 font-display text-lg font-extrabold">Ad<span className="-ml-1 text-brand">Runners</span><span className="hidden text-sm font-semibold text-white/70 lg:inline">staff</span></Link>
          <Jump pages={groups.flatMap((g) => g.items.map((i) => ({ href: i.href, label: i.label, group: g.label })))} />
          <button ref={button} type="button" aria-expanded={sheet} aria-controls="staff-nav" onClick={() => setSheet((s) => !s)} className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-lg border border-white/25 px-3 text-sm font-semibold lg:hidden">{sheet ? <X aria-hidden className="size-4" /> : <Menu aria-hidden className="size-4" />}<span>{sheet ? 'Close' : 'Menu'}</span></button>
        </div>
        <nav id="staff-nav" aria-label="Staff" className={`staff-nav px-3 pb-6 lg:block lg:pt-2 ${sheet ? 'max-lg:h-[calc(100dvh-60px)] max-lg:overflow-y-auto' : 'max-lg:hidden'}`}>
          <ul className="space-y-1">
            {groups.map((g) => {
              const Icon = ICON[g.id], on = open === g.id
              return (
                <li key={g.id}>
                  <button type="button" aria-expanded={on} aria-controls={`staff-g-${g.id}`} onClick={() => setOpen(on ? null : g.id)} className={`flex min-h-[44px] w-full items-center gap-3 rounded-lg px-3 text-left text-sm font-bold hover:bg-white/10 ${g.id === mine ? 'text-white' : 'text-white/80'}`}>
                    <Icon aria-hidden className={`size-5 shrink-0 ${g.id === mine ? 'text-brand' : 'text-white/70'}`} />{g.label}<Count n={g.count} /><ChevronDown aria-hidden className={`size-4 shrink-0 text-white/60 transition-transform motion-reduce:transition-none ${g.count > 0 ? '' : 'ml-auto'} ${on ? 'rotate-180' : ''}`} />
                  </button>
                  <ul id={`staff-g-${g.id}`} hidden={!on} className="mb-2 ml-5 border-l border-white/20 pl-2">
                    {g.items.map((i) => (
                      <li key={i.href}><Link href={i.href} aria-current={i.href === here ? 'page' : undefined} onClick={() => setSheet(false)} className={`flex min-h-[44px] items-center gap-2 rounded-lg px-3 text-sm font-semibold lg:min-h-[38px] ${i.href === here ? 'bg-white text-black' : 'text-white/80 hover:bg-white/10 hover:text-white'}`}>{i.label}<Count n={i.count} /></Link></li>
                    ))}
                  </ul>
                </li>
              )
            })}
          </ul>
        </nav>
      </header>
      <div className="flex min-w-0 flex-col">
        <div className="staff-tools flex flex-wrap items-center gap-2 px-4 py-3 text-sm max-lg:order-last max-lg:justify-center max-lg:border-t max-lg:border-border max-lg:pb-20 lg:justify-end lg:px-8">
          <span className="mr-1 text-mid">Signed in as {roleLabel}</span>{tools}
        </div>
        <main className="staff-main mx-auto w-full max-w-6xl px-4 pb-10 pt-6 lg:px-8 lg:pt-2">{children}</main>
      </div>
    </div>
  )
}
