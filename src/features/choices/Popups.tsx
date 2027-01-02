import Link from 'next/link'
import { acceptTerms, fixDetail } from '@/server/actions/choices'
import { PostalInput } from '@/features/forms/AddressFill'
import { SelfForm } from './SelfForm'
import { field } from './styles'

export interface TermsPending { audience: string; version: number; summary: string; url: string; published: string }
export interface DataCheck { code: string; level: 'blocking' | 'warning'; title: string; text: string; field?: string; label?: string; value?: string; href?: string }

/** "We have updated our terms": what changed in a sentence or two, the link to read them, one button. The answer is
 *  logged. The page behind is dimmed until the person agrees. */
export function TermsPopup({ terms }: { terms: TermsPending | null }) {
  if (!terms) return null
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-4 sm:items-center" role="dialog" aria-modal="true" aria-labelledby="terms-pop-title" data-testid="terms-popup">
      <div className="max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-2xl bg-white p-6 shadow-xl">
        <h2 id="terms-pop-title" className="font-display text-2xl font-extrabold tracking-tight text-black">We have updated our terms</h2>
        <p className="mt-1 text-sm text-mid">Published {terms.published}</p>
        <p className="mt-3 text-black">{terms.summary}</p>
        <p className="mt-3"><Link href={terms.url} target="_blank" className="font-semibold text-brand-dark underline underline-offset-2">Read the terms (opens in a new tab)</Link></p>
        <div className="mt-5"><SelfForm run={acceptTerms} label="I agree" fields={{ audience: terms.audience, version: String(terms.version) }} /></div>
      </div>
    </div>
  )
}

/** Details to fix: a blocking one stays until it is fixed; a warning can be set aside for 30 days. A detail with a
 *  field is fixed right here; the others link to their page. */
export function DataChecks({ checks }: { checks: DataCheck[] }) {
  if (checks.length === 0) return null
  const blocking = checks.some((c) => c.level === 'blocking')
  return (
    <aside className="mb-6 min-w-0 rounded-2xl border border-border border-t-4 border-t-brand bg-white p-4 sm:p-5" aria-labelledby="data-pop-title" data-testid="data-checks">
      <h2 id="data-pop-title" className="font-display text-lg font-bold text-black">{blocking ? 'Details needed before your run can go on' : 'A few details to check'}</h2>
      <ul className="mt-2 divide-y divide-border">
        {checks.map((c) => (
          <li key={c.code} className="min-w-0 py-3" data-level={c.level}>
            <p className="font-semibold text-black">{c.title}{c.level === 'blocking' && <span className="ml-2 text-xs font-bold uppercase tracking-wide text-red-700">Needed</span>}</p>
            <p className="mb-2 text-sm text-mid">{c.text}</p>
            {c.field ? (
              <SelfForm run={fixDetail} label="Save" className="flex flex-wrap items-end gap-3" fields={{ code: c.code }}>
                <label className="min-w-0 text-sm font-semibold text-black">{c.label}<br />{c.field === 'postal_code' ? <PostalInput name="value" defaultValue={c.value ?? ''} required className={`${field} mt-1 sm:w-64`} /> : <input name="value" defaultValue={c.value ?? ''} required inputMode={c.field === 'phone' ? 'tel' : undefined}
                  autoComplete={c.field === 'phone' ? 'tel' : 'name'} className={`${field} mt-1 sm:w-64`} />}</label>
              </SelfForm>
            ) : c.href ? <Link href={c.href} className="inline-flex min-h-[44px] items-center font-semibold text-brand-dark underline underline-offset-2">Open the page to fix it</Link> : null}
            {c.level === 'warning' && <div className="mt-2"><SelfForm run={fixDetail} label="Remind me in 30 days" quiet fields={{ code: c.code, what: 'later', value: c.value ?? '' }} /></div>}
          </li>))}
      </ul>
    </aside>
  )
}
