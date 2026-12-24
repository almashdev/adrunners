import { HangerArt, QrArt, tradeOf } from './HangerArt'

// Small drawings of what the request page shows after a run. They are drawings, not screenshots, and carry no numbers
// that could be read as a real result.
export function ProofArt({ kind }: { kind: 'camera' | 'scan' | 'stamp' }) {
  return (
    <div className="relative h-44 overflow-hidden border-b border-black/10 bg-[#e9f1f6]" aria-hidden="true">
      {kind === 'camera' && (
        <svg viewBox="0 0 340 176" className="h-full w-full" preserveAspectRatio="xMidYMid slice">
          <path d="M0 40 120 0M0 120 340 30M60 176 180 0M210 176 300 0M0 176 340 100" stroke="#fff" strokeWidth="11" /><path d="M0 120 340 30" stroke="#fff" strokeWidth="17" />
          <path d="M38 128 96 95 150 98 206 66 272 60" fill="none" stroke="#1872ad" strokeWidth="4" strokeDasharray="1 9" strokeLinecap="round" />
          {[[38, 128], [96, 95], [206, 66]].map(([x, y]) => <circle key={x} cx={x} cy={y} r="6" fill="#1872ad" stroke="#fff" strokeWidth="3" />)}
          <g transform="rotate(4 280 80)"><rect x="226" y="18" width="92" height="112" rx="6" fill="#fff" /><rect x="233" y="25" width="78" height="80" rx="3" fill="#23394a" /><rect x="245" y="25" width="50" height="80" fill="#2e4b60" /><circle cx="286" cy="62" r="4" fill="#e6c36f" /><rect x="279" y="60" width="14" height="32" rx="2" fill="#fff" /><rect x="279" y="70" width="14" height="12" fill="#2b92d9" /><rect x="233" y="112" width="44" height="5" rx="2.500" fill="#c9c4bb" /><circle cx="305" cy="114" r="6" fill="#2f8f4e" /><path d="m302 114 2.200 2.200 4-4.200" fill="none" stroke="#fff" strokeWidth="1.800" /></g>
        </svg>)}
      {kind === 'scan' && (
        <svg viewBox="0 0 340 176" className="h-full w-full" preserveAspectRatio="xMidYMid slice">
          <rect x="34" y="34" width="108" height="108" rx="12" fill="#fff" /><QrArt x={50} y={50} size={76} />
          <path d="M26 56V38a12 12 0 0 1 12-12h18M150 56V38a12 12 0 0 0-12-12h-18M26 120v18a12 12 0 0 0 12 12h18M150 120v18a12 12 0 0 1-12 12h-18" fill="none" stroke="#1872ad" strokeWidth="4" strokeLinecap="round" />
          {[30, 62, 88, 70, 52, 38].map((h, i) => <rect key={i} className="bar" style={{ ['--i' as string]: i }} x={182 + i * 23} y={142 - h} width="15" height={h} rx="4" fill={i === 2 ? '#1872ad' : '#9ccbe9'} />)}<path d="M176 146h142" stroke="#0d0d0d" strokeOpacity="0.25" strokeWidth="2" />
        </svg>)}
      {kind === 'stamp' && (
        <div className="flex h-full items-start justify-center gap-4 pt-5">
          <HangerArt trade={tradeOf('landscaping')} className="h-[230px] w-auto shrink-0 drop-shadow-lg" />
          <div className="mt-3 w-36 space-y-2.5 rounded-xl bg-white p-3 shadow-sm"><i className="block h-2 w-20 rounded-full bg-black/20" /><i className="block h-2 w-28 rounded-full bg-black/10" /><i className="block h-2 w-24 rounded-full bg-black/10" /><span className="block rounded-lg bg-brand-dark py-2 text-center text-xs font-bold text-white">Approve proof</span><span className="block text-center text-[0.6875rem] font-semibold text-mid">Ask for changes</span></div>
        </div>)}
    </div>
  )
}
