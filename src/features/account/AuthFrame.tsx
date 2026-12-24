import type { ReactNode } from 'react'
import { Icon } from '@/features/site/icons'

// What an account is for, beside the sign-in form.
const POINTS: Array<[string, string, string]> = [
  ['calendar', 'Every request in one place', 'The run date, the slots and what happens next.'],
  ['upload', 'Send artwork, approve proofs', 'Nothing is printed until you approve it.'],
  ['form', 'Quotes, receipts and signed terms', 'Download them when you need them.'],
]
export function AuthFrame({ children }: { children: ReactNode }) {
  return (
    <div className="grid items-start gap-10 lg:grid-cols-[minmax(0,28rem)_minmax(0,1fr)] lg:gap-16">
      <div className="min-w-0">{children}</div>
      <ul className="grid gap-6 rounded-3xl bg-cream p-6 sm:p-8">{POINTS.map(([i, t, d]) => <li key={t} className="flex gap-4"><Icon name={i} className="mt-0.5 h-6 w-6 shrink-0 text-brand-dark" /><div><p className="font-display text-lg font-bold text-black">{t}</p><p className="mt-0.5 text-mid">{d}</p></div></li>)}</ul>
    </div>
  )
}
