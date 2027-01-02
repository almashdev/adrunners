import Link from 'next/link'
import { stop } from '@almash/kit/time'
import { Act } from './Act'
import { sbtn2, sinput } from './styles'
import { Badge, Panel, Table, td, when } from './ui'

export interface ProgramTermsState { draft: { version: number; body: string; updated_at: string } | null; current: { version: number; body: string; published_at: string } | null
  people: Array<{ id: string; name: string; doc_id: string | null; state: string; signed_at: string | null; sent_at: string | null }> }
const STATE: Record<string, [string, string]> = { no_email: ['No email on file', 'late'], next: ['Goes out in a few minutes', 'new'], sent: ['Waiting for a signature', 'waiting'], opened: ['Opened, not signed', 'waiting'], part: ['Waiting for a signature', 'waiting'], expired: ['The link ended', 'late'], signed: ['Signed', 'done'], withdrawn: ['Withdrawn', 'closed'] }

/** The program terms distributors sign (0220). A draft stays a draft until an Admin publishes it: nothing is sent before. */
export function ProgramTerms({ d }: { d: ProgramTermsState }) {
  const signed = d.people.filter((x) => x.state === 'signed').length
  return (
    <Panel title="Program terms distributors sign">
      <div className="space-y-4" id="program-terms" data-testid="program-terms">
        <p className="text-sm text-mid">{d.current ? `Version ${d.current.version} counts since ${stop(when(d.current.published_at))} ${signed} of ${d.people.length} signed.` : 'Nothing is published yet, so nobody was asked to sign. Read the draft, change what you want, then publish it.'}</p>
        <Act action="program_terms_save" label="Save the draft" quiet className="space-y-2">
          <label className="block text-sm font-semibold text-black">{d.draft ? `Draft of version ${d.draft.version}` : 'Write the next version'}<textarea name="body" required minLength={50} maxLength={20000} rows={16} defaultValue={d.draft?.body ?? d.current?.body ?? ''} className={`${sinput} mt-1 py-2 font-normal`} /></label>
          <p className="text-sm text-mid">A line that starts with ## is a heading.</p>
        </Act>
        {d.draft && <details><summary className={`${sbtn2} cursor-pointer list-none`}>Publish the saved draft</summary>
          <Act action="program_terms_publish" label="Yes, publish and ask everyone to sign" className="mt-3 space-y-2"><p className="text-sm text-black">Each active or paused distributor gets an email with a page to sign. Who did not sign gets a reminder after 3 and 7 days, and then Operations get a To do to call.{d.current ? ' Everyone signs again, also who signed the version before.' : ''}</p></Act></details>}
        {d.people.length > 0 && <Table head={['Distributor', 'State', 'Day']} label="Who signed the program terms">{d.people.map((x) => (
          <tr key={x.id}><td className={td}><Link className="underline" href={x.doc_id ? `/staff/documents/${x.doc_id}` : `/staff/distributors/${x.id}`}>{x.name}</Link></td><td className={td}><Badge status={STATE[x.state]?.[1] ?? 'new'} word={STATE[x.state]?.[0] ?? x.state} /></td><td className={td}>{when(x.signed_at ?? x.sent_at)}</td></tr>))}</Table>}
      </div>
    </Panel>
  )
}
