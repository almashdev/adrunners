'use client'

import { useEffect, useState } from 'react'
import { HangerArt, TRADES } from './HangerArt'
import { stopped } from './Motion'

// The hero's picture: our door hanger on a front door, close up, swinging a little as it is hung. Every few seconds the
// next trade's design takes its place; a tap on a trade shows that one and stops the change. The door is drawn to the same
// scale as the 4 x 9 inch card. Only transform and opacity move.
export function DoorScene() {
  const [i, setI] = useState(0)
  const [auto, setAuto] = useState(true)
  useEffect(() => {
    if (!auto || stopped()) return
    const t = window.setInterval(() => { if (!document.hidden && !stopped()) setI((n) => (n + 1) % TRADES.length) }, 4800)
    return () => window.clearInterval(t)
  }, [auto])
  const t = TRADES[i]!
  return (
    <figure className="ds" data-testid="door-scene">
      <div className="ds__stage" role="img" aria-label={`A front door with a 4 by 9 inch door hanger on the handle. Sample design for a ${t.name.toLowerCase()}.`}>
        <svg viewBox="0 0 520 560" className="ds__door" aria-hidden="true" preserveAspectRatio="xMidYMid slice">
          <defs>
            <linearGradient id="ds-w" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#d8d2c6" /><stop offset="1" stopColor="#a79f92" /></linearGradient>
            <linearGradient id="ds-d" x1="0" y1="0" x2="0.4" y2="1"><stop offset="0" stopColor="#2a4355" /><stop offset="1" stopColor="#14222d" /></linearGradient>
            <linearGradient id="ds-p" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#0d1820" /><stop offset="0.5" stopColor="#223644" /><stop offset="1" stopColor="#35536a" /></linearGradient>
            <radialGradient id="ds-l" cx="0.92" cy="0.1" r="0.85"><stop offset="0" stopColor="#ffe2a6" stopOpacity="0.75" /><stop offset="0.45" stopColor="#ffd488" stopOpacity="0.18" /><stop offset="1" stopColor="#ffd488" stopOpacity="0" /></radialGradient>
            <radialGradient id="ds-k" cx="0.35" cy="0.3" r="0.8"><stop offset="0" stopColor="#fff6dc" /><stop offset="0.35" stopColor="#d9b35f" /><stop offset="1" stopColor="#6f501a" /></radialGradient>
          </defs>
          <rect width="520" height="560" fill="url(#ds-w)" />
          {Array.from({ length: 15 }, (_, k) => <g key={k}><rect x="404" y={k * 40} width="116" height="39" fill="#fff" opacity="0.1" /><rect x="404" y={k * 40 + 37} width="116" height="3" fill="#000" opacity="0.14" /></g>)}
          <rect x="356" width="50" height="560" fill="#f7f4ee" /><rect x="356" width="7" height="560" fill="#000" opacity="0.18" /><rect x="400" width="6" height="560" fill="#000" opacity="0.12" />
          <rect width="352" height="560" fill="url(#ds-d)" /><rect x="346" width="8" height="560" fill="#000" opacity="0.4" />
          {[[-150, -190, 350, 340], [-150, 200, 350, 420]].map(([x, y, w, h]) => <g key={y}><rect x={x} y={y} width={w} height={h} rx="6" fill="url(#ds-p)" /><rect x={x! + 20} y={y! + 20} width={w! - 40} height={h! - 40} rx="4" fill="url(#ds-d)" stroke="#fff" strokeOpacity="0.07" strokeWidth="2" /></g>)}
          <g><rect x="446" y="84" width="34" height="58" rx="7" fill="#1b1b1b" /><rect x="452" y="92" width="22" height="40" rx="4" fill="#ffe9bd" /><path d="M440 86h46l-10-16h-26z" fill="#111" /></g>
          <text x="463" y="214" textAnchor="middle" fontSize="40" fontWeight="800" fontFamily="var(--font-display), sans-serif" fill="#1b1b1b">24</text>
          <rect width="520" height="560" fill="url(#ds-l)" />
          <circle cx="277" cy="118" r="40" fill="#8a672a" /><circle cx="277" cy="118" r="40" fill="url(#ds-k)" opacity="0.75" /><circle cx="277" cy="118" r="33" fill="#000" opacity="0.18" />
        </svg>
        <div key={i} className="ds__hang"><HangerArt trade={t} className="block h-auto w-full" /></div>
        <svg viewBox="0 0 60 60" className="ds__knob" aria-hidden="true"><defs><radialGradient id="ds-k2" cx="0.36" cy="0.3" r="0.8"><stop offset="0" stopColor="#fffbe9" /><stop offset="0.3" stopColor="#e6c36f" /><stop offset="0.75" stopColor="#9b7429" /><stop offset="1" stopColor="#5d4212" /></radialGradient></defs><circle cx="30" cy="30" r="28" fill="url(#ds-k2)" /><ellipse cx="22" cy="18" rx="9" ry="5" fill="#fff" opacity="0.55" transform="rotate(-30 22 18)" /></svg>
      </div>
      <figcaption className="mt-3">
        <span className="mb-2 block text-xs font-medium text-white/65">Sample designs, drawn to size on a 4 x 9 inch card</span>
        <span className="flex flex-wrap gap-2">{TRADES.map((x, n) => <button key={x.id} type="button" aria-pressed={n === i} onClick={() => { setI(n); setAuto(false) }} className={`inline-flex min-h-[44px] items-center rounded-full border px-3.5 text-sm font-semibold ${n === i ? 'border-white bg-white text-black' : 'border-white/25 text-white/85 hover:border-white/60'}`}>{x.name}</button>)}</span>
      </figcaption>
    </figure>
  )
}
