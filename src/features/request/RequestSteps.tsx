import { Check } from 'lucide-react'

// Where a request stands, as six steps. A cancelled request has no steps to show.
const STEPS = ['Requested', 'Quoted', 'Paid', 'Proof approved', 'Printed', 'Delivered']
const AT: Record<string, number> = { requested: 0, quoted: 1, booked: 2, artwork_ok: 3, printed: 4, delivered: 5 }
// A customer who brings printed pieces has no proof to approve and nothing for us to print.
const OWN = ['Requested', 'Quoted', 'Paid', 'Pieces received', 'Packed', 'Delivered']
/** What a status says to a customer who brings printed pieces, where it differs from the usual words. */
export const OWN_WORDS: Record<string, string> = { artwork_ok: 'Your pieces are here.', printed: 'Packed for the run.' }
export function RequestSteps({ status, proof, own = false }: { status: string; proof: string; own?: boolean }) {
  const steps = own ? OWN : STEPS
  const n = status === 'booked' && proof === 'approved' ? 3 : AT[status]
  if (n === undefined) return null
  return (
    <div className="mb-8">
    <p className="mb-2 font-display font-bold text-black sm:hidden" aria-hidden="true">{steps[n]}<span className="font-medium text-mid">, step {n + 1} of {steps.length}</span></p>
    <ol className="grid grid-cols-6 gap-1.5" aria-label="Progress" data-testid="request-steps">
      {steps.map((s, i) => (
        <li key={s} aria-current={i === n ? 'step' : undefined} className="min-w-0">
          <span className={`flex h-2 rounded-full ${i <= n ? 'bg-brand-dark' : 'bg-black/12'}`} aria-hidden="true" />
          <span className={`mt-2 hidden items-center gap-1 text-sm leading-tight sm:flex ${i === n ? 'font-bold text-black' : i < n ? 'text-black/70' : 'text-mid'}`}>{i < n && <Check className="h-3.5 w-3.5 shrink-0 text-brand-dark" strokeWidth={3} aria-hidden="true" />}{s}{i <= n && <span className="sr-only"> (reached)</span>}</span>
        </li>
      ))}
    </ol>
    </div>
  )
}
