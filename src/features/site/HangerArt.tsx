import { useId } from 'react'
import { Droplets, Hammer, Leaf, Smile, UtensilsCrossed, type LucideIcon } from 'lucide-react'

// Our product, drawn: a 4 x 9 inch door hanger (viewBox 160 x 360, 40 units to the inch) with its hook cut, printed for a
// few trades. The designs are samples: no real business, a 555 number and a QR pattern that leads nowhere.
export interface Trade { id: string; name: string; head: [string, string]; offer: string; small: string; a: string; b: string; ink: string; I: LucideIcon }
export const TRADES: Trade[] = [
  { id: 'plumbing', name: 'Plumber', head: ['Drip,', 'drip, drip?'], offer: '$40 off', small: 'your first repair', a: '#1872ad', b: '#0b3b5c', ink: '#ffffff', I: Droplets },
  { id: 'restaurant', name: 'Restaurant', head: ['Dinner, two', 'streets away.'], offer: '2 for 1', small: 'mains on Tuesdays', a: '#d9482b', b: '#7f1d12', ink: '#fff6e9', I: UtensilsCrossed },
  { id: 'landscaping', name: 'Lawn care', head: ['Your lawn,', 'sorted.'], offer: 'Free quote', small: 'within one day', a: '#2f8f4e', b: '#134526', ink: '#ffffff', I: Leaf },
  { id: 'dental', name: 'Dentist', head: ['A dentist', 'nearby.'], offer: 'New here?', small: 'We are taking patients', a: '#17a2a2', b: '#0a4a55', ink: '#ffffff', I: Smile },
  { id: 'renovation', name: 'Contractor', head: ['New deck', 'by summer.'], offer: 'Book now', small: 'spring dates open', a: '#e39a2d', b: '#7a4306', ink: '#ffffff', I: Hammer },
]
export const tradeOf = (id: string) => TRADES.find((t) => t.id === id) ?? TRADES[0]!

/** The card's outline with the hook: a round hole and a cut to the top edge, drawn as one line. */
const CARD = 'M12 0H106L97.4 23.3A27 27 0 1 0 101.3 27.4L112 0H148A12 12 0 0 1 160 12V348A12 12 0 0 1 148 360H12A12 12 0 0 1 0 348V12A12 12 0 0 1 12 0Z'

const QR = ['1111111010111', '1000001011001', '1011101001011', '1011101011101', '1000001010010', '1111111010101', '0000000011010', '1011011100111', '0110100101100', '1111111011010', '1000001001101', '1011101110010', '1111111010111']
export function QrArt({ x, y, size, ink = '#0d0d0d' }: { x: number; y: number; size: number; ink?: string }) {
  const c = size / 13
  return <g><rect x={x - c} y={y - c} width={size + 2 * c} height={size + 2 * c} rx={c} fill="#fff" /><path fill={ink} d={QR.flatMap((r, j) => [...r].map((v, i) => (v === '1' ? `M${(x + i * c).toFixed(1)} ${(y + j * c).toFixed(1)}h${c.toFixed(2)}v${c.toFixed(2)}h-${c.toFixed(2)}z` : ''))).join('')} /></g>
}

export function HangerArt({ trade, className = '', title }: { trade: Trade; className?: string; title?: string }) {
  const { I } = trade, g = `hg-${useId()}`   // the same card stands on a page more than once
  const long = Math.max(...trade.head.map((h) => h.length)) > 10
  return (
    <svg viewBox="0 0 160 360" className={className} {...(title ? { role: 'img', 'aria-label': title } : { 'aria-hidden': true })}>
      <defs>
        <linearGradient id={g} x1="0" y1="0" x2="0.35" y2="1"><stop offset="0" stopColor={trade.a} /><stop offset="1" stopColor={trade.b} /></linearGradient>
        <linearGradient id={`${g}-s`} x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="#fff" stopOpacity="0.28" /><stop offset="0.16" stopColor="#fff" stopOpacity="0" /><stop offset="0.86" stopColor="#000" stopOpacity="0" /><stop offset="1" stopColor="#000" stopOpacity="0.22" /></linearGradient>
        <clipPath id={`${g}-c`}><path d={CARD} /></clipPath>
      </defs>
      <g clipPath={`url(#${g}-c)`} fontFamily="var(--font-display), system-ui, sans-serif">
        <rect width="160" height="360" fill={`url(#${g})`} />
        <circle cx="132" cy="196" r="74" fill="#fff" opacity="0.08" /><circle cx="28" cy="238" r="46" fill="#000" opacity="0.1" />
        <text x="16" y="92" fontSize="9.5" fontWeight="700" letterSpacing="1.4" fill={trade.ink} opacity="0.85">YOUR BUSINESS</text>
        <text x="16" y="120" fontSize={long ? 20 : 25} fontWeight="800" letterSpacing="-0.6" fill={trade.ink}>{trade.head[0]}</text>
        <text x="16" y={long ? 143 : 147} fontSize={long ? 20 : 25} fontWeight="800" letterSpacing="-0.6" fill={trade.ink}>{trade.head[1]}</text>
        <I x={42} y={160} width={76} height={76} stroke={trade.ink} strokeWidth={1.5} />
        <rect x="0" y="252" width="160" height="108" fill="#fff" />
        <text x="14" y="277" fontSize="18" fontWeight="800" letterSpacing="-0.5" fill="#0d0d0d">{trade.offer}</text>
        <text x="14" y="291" fontSize="8.6" fontWeight="600" fill="#5b5650">{trade.small}</text>
        <QrArt x={16} y={303} size={42} />
        <text x="70" y="319" fontSize="8.4" fontWeight="600" fill="#5b5650">Scan or call</text>
        <text x="70" y="336" fontSize="14.5" fontWeight="800" fill={trade.b}>555 0100</text>
        <rect width="160" height="360" fill={`url(#${g}-s)`} />
      </g>
      <path d={CARD} fill="none" stroke="#fff" strokeOpacity="0.35" />
    </svg>
  )
}
