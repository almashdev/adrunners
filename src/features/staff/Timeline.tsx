import { Check } from 'lucide-react'
import type { Step } from './booking-next'
import { when } from './ui'

/** The steps from request to delivery. A computer shows all six in a row; a phone shows a bar and the step it is on. */
export function Timeline({ steps, cancelled }: { steps: Step[]; cancelled: boolean }) {
  const last = steps.reduce((n, s, i) => (s.state === 'next' ? n : i), 0)
  return (
    <ol aria-label="Progress" className="mb-5 grid grid-cols-6 gap-1 sm:gap-2" data-testid="booking-timeline">
      {steps.map((s, i) => (
        <li key={s.id} aria-current={s.state === 'now' ? 'step' : undefined} className="min-w-0">
          <span aria-hidden className={`block h-1.5 rounded-full ${cancelled && s.state !== 'next' ? 'bg-neutral-400' : s.state === 'next' ? 'bg-border' : 'bg-brand-dark'}`} />
          <span className={`mt-1.5 items-center gap-1 text-xs font-semibold sm:flex ${i === last ? `flex whitespace-nowrap ${i > 3 ? 'max-sm:justify-end' : ''}` : 'max-sm:sr-only'} ${s.state === 'next' ? 'text-mid' : 'text-black'}`}>{s.state === 'done' && <Check aria-hidden className="size-3.5 shrink-0 text-brand-dark" />}{s.label}</span>
          {s.at && <span className="block text-xs text-mid max-sm:sr-only">{when(s.at)}</span>}
        </li>))}
    </ol>
  )
}
