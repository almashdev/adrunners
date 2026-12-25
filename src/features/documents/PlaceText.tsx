import type { Kind } from './model'

/** The words in a place, sized as the PDF prints them. */
export const PlaceText = ({ kind, h, children }: { kind: Kind; h: number; children: string }) => {
  const hand = kind === 'signature' || kind === 'initials'
  return <span className={`pointer-events-none block w-full truncate px-0.5 ${hand ? 'font-serif italic text-blue-900' : 'text-black'}`} style={{ fontSize: `min(${(h * 72).toFixed(2)}cqh, ${kind === 'signature' ? 3 : hand ? 1.9 : 1.35}cqh)`, lineHeight: 1.2 }}>{children}</span>
}
