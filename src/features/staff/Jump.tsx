'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Search } from 'lucide-react'
import { NAV } from './nav'

interface Hit { kind: string; title: string; detail: string | null; url: string }
const KIND: Record<string, string> = { page: 'Page', booking: 'Slot request', advertiser: 'Advertiser', run: 'Run', document: 'Document' }

/** Search for staff: a page of the menu, a booking number, a business, a person or an area. "/" or Ctrl+K puts the cursor in it. */
export function Jump({ pages }: { pages: Array<{ href: string; label: string; group: string }> }) {
  const router = useRouter()
  const box = useRef<HTMLInputElement>(null)
  const [q, setQ] = useState('')
  const [found, setFound] = useState<{ q: string; hits: Hit[] } | null>(null)
  const [open, setOpen] = useState(false)
  const [at, setAt] = useState(0)
  const words = q.trim().toLowerCase()
  const local: Hit[] = words.length < 2 ? [] : pages.filter((p) => `${p.label} ${NAV.find((n) => n.href === p.href)?.more ?? ''}`.toLowerCase().includes(words)).slice(0, 4).map((p) => ({ kind: 'page', title: p.label, detail: p.group, url: p.href }))
  const hits = [...local, ...(found?.q === words ? found.hits : [])]
  // words typed while the page was still loading (a slow phone) search too
  useEffect(() => { if (box.current?.value) setQ(box.current.value) }, [])
  useEffect(() => {
    if (words.length < 2) return
    const stop = new AbortController()
    const t = setTimeout(async () => {
      try {
        const r = await fetch(`/api/staff/jump?q=${encodeURIComponent(words)}`, { cache: 'no-store', signal: stop.signal })
        if (r.ok) setFound({ q: words, hits: ((await r.json()) as { hits: Hit[] }).hits })
      } catch { /* a newer search replaced this one, or the network is away: the pages above still work */ }
    }, 200)
    return () => { clearTimeout(t); stop.abort() }
  }, [words])
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement
      if (e.key.toLowerCase() === 'k' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); box.current?.focus(); return }
      if (e.key === '/' && !e.ctrlKey && !e.metaKey && !/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) && !el.isContentEditable) { e.preventDefault(); box.current?.focus() }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [])
  const go = (h: Hit | undefined) => { if (!h) return; setOpen(false); setQ(''); box.current?.blur(); router.push(h.url) }
  const show = open && words.length >= 2
  const pick = Math.min(at, Math.max(hits.length - 1, 0))
  return (
    <div className="relative min-w-0 flex-1 lg:flex-none" onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false) }}>
      <Search aria-hidden className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-white/60" />
      <input ref={box} type="search" role="combobox" aria-label="Search bookings, businesses and pages" aria-expanded={show} aria-controls="staff-jump" aria-autocomplete="list" aria-activedescendant={show && hits.length ? `staff-jump-${pick}` : undefined}
        value={q} placeholder="Search" autoComplete="off" maxLength={60} onFocus={() => setOpen(true)} onChange={(e) => { setQ(e.target.value); setAt(0); setOpen(true) }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (hits.length) setAt((pick + (e.key === 'ArrowDown' ? 1 : -1) + hits.length) % hits.length) }
          else if (e.key === 'Enter') { e.preventDefault(); go(hits[pick]) } else if (e.key === 'Escape') { setOpen(false); setQ('') }
        }}
        className="min-h-[44px] w-full rounded-lg border border-white/25 bg-white/10 pl-9 pr-3 text-base text-white max-[359px]:placeholder:text-transparent placeholder:text-white/70 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/40" />
      {show && (
        <div className="fixed inset-x-2 top-[62px] z-50 overflow-hidden rounded-xl border border-border bg-white text-black shadow-xl lg:left-3 lg:right-auto lg:top-[132px] lg:w-[380px]">
          <ul id="staff-jump" role="listbox" aria-label="Results" className="max-h-[60dvh] overflow-y-auto">
            {hits.map((h, i) => (
              <li key={`${h.url}-${h.title}`} id={`staff-jump-${i}`} role="option" aria-selected={i === pick} onMouseDown={(e) => { e.preventDefault(); go(h) }} onMouseEnter={() => setAt(i)} className={`flex min-h-[52px] cursor-pointer items-center justify-between gap-3 px-4 py-2 ${i === pick ? 'bg-brand-light' : ''}`}>
                <span className="min-w-0"><span className="block truncate text-sm font-semibold">{h.title}</span>{h.detail && <span className="block truncate text-xs text-mid">{h.detail}</span>}</span><span className="shrink-0 text-xs text-mid">{KIND[h.kind] ?? h.kind}</span>
              </li>))}
          </ul>
          {hits.length === 0 && <p role="status" className="px-4 py-3 text-sm text-mid">{found?.q === words ? 'Nothing found. Try a booking number, a business or an area.' : 'Searching'}</p>}
        </div>)}
    </div>
  )
}
