/** Dots in a square, 0 to 100 both ways: where photos were taken, with no map and no address behind them. */
export function Coverage({ points, label }: { points: Array<[number, number]>; label: string }) {
  return (
    <svg viewBox="0 0 100 100" role="img" aria-label={label} className="aspect-square w-full max-w-sm rounded-xl border border-border bg-cream">
      {[20, 40, 60, 80].map((n) => <g key={n} stroke="currentColor" className="text-border" strokeWidth={0.4}><line x1={n} x2={n} y1={0} y2={100} /><line y1={n} y2={n} x1={0} x2={100} /></g>)}
      {points.map(([x, y], i) => <circle key={i} cx={x} cy={y} r={2.4} className="fill-brand-dark" fillOpacity={0.7} />)}
    </svg>
  )
}
