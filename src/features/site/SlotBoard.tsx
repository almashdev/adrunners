'use client'

import Link from 'next/link'
import { useState } from 'react'
import { Lock } from 'lucide-react'
import { requestHref } from '@/features/request/quick'
import { useSite } from './SiteContext'
import { Icon, TradeIcon } from './icons'
import { EXCLUSIVITY as X, SLOT_BOARD as S } from './home-copy'
import { Arrow, btn } from './Parts'

// Industry exclusivity, shown instead of told: one run, one card per industry. Tapping yours claims it and closes it to
// everyone else. The industries are the real list of the request form; nothing here is a booking.
export function SlotBoard() {
  const { site } = useSite()
  const list = site.industries.filter((i) => i.id !== 'other').slice(0, 8)
  const [mine, setMine] = useState('')
  const name = list.find((i) => i.id === mine)?.name
  return (
    <div className="rv min-w-0 rounded-3xl border border-white/12 bg-white/[0.06] p-5 sm:p-8" data-testid="slot-board">
      <h3 className="font-display text-2xl font-extrabold leading-tight text-white">{X.title}<span className="text-brand">{X.accent}</span></h3>
      <p className="mt-2.5 leading-relaxed text-white/70">{X.body}</p>
      <p className="mt-5 text-sm font-semibold text-white">{S.title}. <span className="font-normal text-white/70">{S.lead}</span></p>
      <div className="@container"><ul className="mt-3 grid gap-2.5 @[15rem]:grid-cols-2 @[31.25rem]:grid-cols-4">
        {list.map((i) => { const on = i.id === mine; return (
          <li key={i.id}><button type="button" aria-pressed={on} onClick={() => setMine(on ? '' : i.id)}
            className={`slot flex h-full min-h-[118px] w-full flex-col items-start justify-between overflow-hidden rounded-xl border p-3 text-left ${on ? 'is-mine border-brand bg-brand-dark text-white' : 'border-white/15 bg-black/40 text-white/85 hover:border-white/45'}`}>
            <span className="flex w-full items-center justify-between"><TradeIcon id={i.id} className="h-5 w-5" />{on && <Lock className="success-pop h-4 w-4" strokeWidth={2.5} aria-hidden="true" />}</span>
            <span className="w-full"><span className="block text-[0.8125rem] font-semibold leading-tight">{i.name}</span><span className={`text-xs ${on ? 'text-white' : 'text-white/60'}`}>{on ? S.yours : S.available}</span></span>
          </button></li>) })}
      </ul></div>
      <p className="mt-3 min-h-[3rem] text-sm font-medium text-white/85" aria-live="polite">{name ? S.closed(name) : S.start}</p>
      <ul className="space-y-2 border-t border-white/12 pt-4">{X.points.map((p) => <li key={p.text} className="flex gap-3 text-sm leading-relaxed text-white/80"><Icon name={p.icon} className="mt-0.5 h-5 w-5 shrink-0 text-brand" />{p.text}</li>)}</ul>
      <Link href={requestHref({ industry: mine })} className={`${btn} mt-5 w-full`}>{X.cta}<Arrow /></Link>
    </div>
  )
}
