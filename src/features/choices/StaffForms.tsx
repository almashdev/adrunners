'use client'

import { publishTerms, remindDetails } from '@/server/actions/choices'
import { SelfForm } from './SelfForm'
import { field } from './styles'

export function RemindForm({ id, subject = 'advertiser' }: { id: string; subject?: 'advertiser' | 'distributor' }) {
  return <SelfForm run={remindDetails} label="Email a reminder" quiet className="flex flex-wrap items-center gap-3" fields={{ id, subject }} />
}

export function PublishTermsForm() {
  return (
    <SelfForm run={publishTerms} label="Publish and email everyone">
      <label className="block text-sm font-semibold text-black">Who are the terms for<br />
        <select name="audience" className={`${field} mt-1 sm:w-64`}><option value="advertiser">Advertisers</option><option value="distributor">Distributors</option><option value="staff">Staff</option></select></label>
      <label className="block text-sm font-semibold text-black">What changed, in a sentence or two<br />
        <textarea name="summary" required rows={3} maxLength={600} className={`${field} mt-1`} /></label>
      <p className="text-sm text-mid">Advertisers and staff: update the page at /terms first. They are emailed once and see a pop-up until they agree. Distributors: write the whole change here. Their email holds these words and the day the terms start.</p>
    </SelfForm>
  )
}
