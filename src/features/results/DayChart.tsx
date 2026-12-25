'use client'

import { useEffect, useRef, useState } from 'react'
import { calendarDay } from '@/lib/clock'
import { fillDays, niceTop, type DayCount } from './model'

const H = 168, TOP = 10, BASE = H - 24, LEFT = 30
const short = (iso: string) => calendarDay(iso).replace(/, \d{4}$/, '')

/** Scans a day: one series in the brand colour, a round scale, the numbers on hover, focus or tap, and the same as a table. */
export function DayChart({ days, today }: { days: DayCount[]; today: string }) {
  const rows = fillDays(days, today), box = useRef<HTMLDivElement>(null), [w, setW] = useState(600), [at, setAt] = useState<number | null>(null)
  useEffect(() => { const el = box.current; if (!el) return; const o = new ResizeObserver(([e]) => setW(Math.max(240, Math.round(e!.contentRect.width)))); o.observe(el); return () => o.disconnect() }, [])
  if (!rows.length) return null
  const top = niceTop(Math.max(...rows.map((r) => r.scans))), step = (w - LEFT) / rows.length, bar = Math.min(22, Math.max(3, step - 3)), y = (v: number) => BASE - (v / top) * (BASE - TOP)
  const total = rows.reduce((n, r) => n + r.scans, 0), marks = top % 2 ? [0, top] : [0, top / 2, top], hit = at === null ? null : rows[at]!
  const every = Math.max(1, Math.ceil(rows.length / Math.max(2, Math.floor((w - LEFT) / 78))))
  return (
    <figure>
      <figcaption className="text-sm font-semibold text-black">Scans a day</figcaption>
      <div ref={box} className="relative mt-2" onMouseLeave={() => setAt(null)}>
        <svg width={w} height={H} viewBox={`0 0 ${w} ${H}`} role="img" aria-label={`${total} scans over ${rows.length} days. The table below has each day.`} className="block max-w-full">
          {marks.map((m) => <g key={m}><line x1={LEFT} x2={w} y1={y(m)} y2={y(m)} stroke="currentColor" strokeOpacity={m ? 0.1 : 0.3} /><text x={LEFT - 6} y={y(m) + 4} textAnchor="end" className="fill-mid text-[11px] tabular-nums">{m}</text></g>)}
          {rows.map((r, i) => {
            const x = LEFT + i * step + (step - bar) / 2, h = BASE - y(r.scans), rad = Math.min(4, bar / 2, h)
            return (
              <g key={r.day} onMouseEnter={() => setAt(i)} onClick={() => setAt(i)}>
                <rect x={LEFT + i * step} y={0} width={step} height={H} fill="transparent" />
                {h > 0 && <path d={`M${x} ${BASE}V${y(r.scans) + rad}Q${x} ${y(r.scans)} ${x + rad} ${y(r.scans)}H${x + bar - rad}Q${x + bar} ${y(r.scans)} ${x + bar} ${y(r.scans) + rad}V${BASE}Z`} fill={at === i ? 'var(--brand-deep)' : 'var(--brand)'} />}
                {i % every === 0 && LEFT + (i + 0.5) * step < w - 14 && <text x={LEFT + (i + 0.5) * step} y={H - 6} textAnchor="middle" className="fill-mid text-[11px]">{short(r.day)}</text>}
              </g>
            )
          })}
        </svg>
        {hit && at !== null && <p className="pointer-events-none absolute top-0 whitespace-nowrap rounded-lg bg-black px-3 py-2 text-xs text-white shadow-lg" style={{ left: Math.min(Math.max(LEFT + (at + 0.5) * step, 70), w - 70), transform: 'translateX(-50%)' }}>
          <strong className="block">{short(hit.day)}</strong>{hit.scans} {hit.scans === 1 ? 'scan' : 'scans'}{hit.enquiries ? `, ${hit.enquiries} ${hit.enquiries === 1 ? 'enquiry' : 'enquiries'}` : ''}</p>}
      </div>
      <details className="mt-2 text-sm"><summary className="inline-flex min-h-[44px] cursor-pointer items-center font-semibold text-brand-dark">See the numbers</summary>
        <div className="max-h-64 overflow-y-auto"><table className="w-full text-left tabular-nums"><thead><tr className="text-mid"><th className="py-1.5 font-semibold">Day</th><th className="py-1.5 text-right font-semibold">Scans</th><th className="py-1.5 text-right font-semibold">Enquiries</th></tr></thead>
          <tbody>{[...rows].reverse().map((r) => <tr key={r.day} className="border-t border-border"><td className="py-1.5">{calendarDay(r.day, true)}</td><td className="py-1.5 text-right">{r.scans}</td><td className="py-1.5 text-right">{r.enquiries}</td></tr>)}</tbody></table></div></details>
    </figure>
  )
}
