'use client'

import { useState } from 'react'
import { dollarsCents } from '@/lib/money'
import { payCents } from './model'

const slide = 'mt-2 h-11 w-full accent-brand-dark'
/** Doors a day and days a week in, pay out. The person picks every number: only the rate is ours. */
export function Earnings({ rate }: { rate: number }) {
  const [doors, setDoors] = useState(500)
  const [days, setDays] = useState(3)
  const day = payCents(doors, rate)
  return (
    <div className="mt-4 space-y-4">
      <label className="block font-semibold text-black">Doors a day: {doors.toLocaleString('en-CA')}<input type="range" min={100} max={2000} step={50} value={doors} onChange={(e) => setDoors(Number(e.target.value))} className={slide} /></label>
      <label className="block font-semibold text-black">Days a week: {days}<input type="range" min={1} max={7} value={days} onChange={(e) => setDays(Number(e.target.value))} className={slide} /></label>
      <dl className="grid grid-cols-2 gap-2 text-center" aria-live="polite" data-testid="earnings">
        {([['A day', day], ['A week', day * days]] as const).map(([k, v]) => (
          <div key={k} className="rounded-xl bg-cream p-3"><dt className="text-xs font-semibold text-mid">{k}</dt><dd className="mt-1 font-display text-lg font-extrabold text-black sm:text-2xl">{dollarsCents(v)}</dd></div>))}
      </dl>
    </div>
  )
}
