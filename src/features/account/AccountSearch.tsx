'use client'

import { Search } from 'lucide-react'
import Link from 'next/link'
import { useEffect, useState } from 'react'
import type { FoundGroup } from '@/server/account-search'

/** One box over the advertiser's own requests, invoices, proofs and runs. */
export function AccountSearch() {
  const [q, setQ] = useState(''), [d, setD] = useState<{ q: string; groups: FoundGroup[]; message?: string } | null>(null), term = q.trim()
  useEffect(() => {
    if (term.length < 2) return
    const stop = new AbortController(), t = setTimeout(() => {
      fetch(`/api/search/mine?q=${encodeURIComponent(term)}`, { cache: 'no-store', signal: stop.signal }).then((r) => r.json()).then(setD)
        .catch(() => { if (!stop.signal.aborted) setD({ q: term, groups: [], message: 'We could not reach the site. Check your connection and try again.' }) })
    }, 250)
    return () => { clearTimeout(t); stop.abort() }
  }, [term])
  const shown = term.length >= 2 && d?.q === term ? d : null
  return (
    <search className="mb-6 block max-w-2xl" data-testid="account-search">
      <label htmlFor="account-q" className="text-sm font-semibold text-black">Search your account</label>
      <div className="relative mt-1"><Search aria-hidden="true" className="pointer-events-none absolute left-3.5 top-1/2 size-5 -translate-y-1/2 text-mid" />
        <input id="account-q" type="search" autoComplete="off" maxLength={60} value={q} onChange={(e) => setQ(e.target.value)} placeholder="A number, an area or a date" className="min-h-[48px] w-full rounded-xl border border-border bg-white pl-11 pr-3.5 text-base text-black focus:border-brand-dark focus:outline-none focus:ring-2 focus:ring-brand/20" /></div>
      <div role="status">{shown && (shown.message ? <p className="mt-3 text-sm text-black">{shown.message}</p> : shown.groups.length === 0 ? <p className="mt-3 text-sm text-black">Nothing of yours has &quot;{term}&quot; in it. Try a number or an area.</p>
        : <div className="mt-3 space-y-4 rounded-xl border border-border bg-white p-4">{shown.groups.map((g) => <div key={g.key}><p className="text-sm font-semibold text-mid">{g.label}</p><ul>{g.rows.map((r, i) => <li key={r.href + i}><Link href={r.href} className="flex min-h-[44px] flex-wrap items-center justify-between gap-x-4 py-1 text-base"><span className="font-semibold text-brand-dark underline underline-offset-2">{r.title}</span><span className="text-sm text-mid">{r.sub}</span></Link></li>)}</ul></div>)}</div>)}</div>
    </search>
  )
}
