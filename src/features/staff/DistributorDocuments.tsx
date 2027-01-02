import { stop } from '@almash/kit/time'
import { documentState, type DistributorDocs } from '@/features/partner/copy'
import { Act } from './Act'
import { sinput } from './styles'
import { Badge, day, Empty, Panel, when } from './ui'

const lbl = 'text-xs font-semibold uppercase tracking-wide text-mid'
const WORD: Record<string, string> = { waiting: 'To check', approved: 'Approved', returned: 'Sent back', replaced: 'Replaced' }
const TONE: Record<string, string> = { waiting: 'requested', approved: 'approved', returned: 'declined', replaced: 'closed' }

/** What a distributor sent (0198): open it, then approve it or send it back. Under it the list of documents we ask for. */
export function DistributorDocuments({ d }: { d: DistributorDocs }) {
  return (
    <div id="documents" className="scroll-mt-24"><Panel title="Documents">
      {d.docs.length === 0 ? <Empty>Nothing sent yet. They send it from their private page or the app.</Empty> : (
        <ul className="divide-y divide-border" data-testid="distributor-documents">{d.docs.map((x) => (
          <li key={x.id} id={`doc-${x.id}`} className="scroll-mt-24 -mx-2 space-y-2 rounded-lg px-2 py-3 target:bg-brand-light/40">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1"><b className="text-sm text-black">{x.kind}</b><Badge status={TONE[x.status] ?? x.status} word={WORD[x.status]} />
              <a href={`/api/distributor-document/${x.id}`} aria-label={`Open the file of ${x.kind}`} className="inline-flex min-h-11 items-center text-sm font-semibold text-brand-dark underline underline-offset-2">Open the file</a></div>
            <p className="text-sm text-mid">{[`Sent ${stop(when(x.created_at))}`, x.status === 'approved' ? `${documentState(x, day)}.` : x.status === 'returned' ? `Sent back: ${x.reason}` : x.ends_on ? `Ends ${day(x.ends_on)}.` : '',
              x.decided_by ? `Answered by ${x.decided_by}, ${stop(when(x.decided_at))}` : '', x.opened ? `Opened ${x.opened} ${x.opened === 1 ? 'time' : 'times'} by our team.` : ''].filter(Boolean).join(' ')}</p>
            {x.status === 'waiting' && (
              <div className="grid items-end gap-3 sm:grid-cols-2">
                <Act action="distributor_doc_act" hidden={{ id: x.id, what: 'approve' }} label="Approve" className="space-y-2">
                  {x.needs_end && <div><label className={lbl} htmlFor={`end-${x.id}`}>It ends on, as the document says</label><input id={`end-${x.id}`} name="ends_on" type="date" required defaultValue={x.ends_on ?? ''} className={sinput} /></div>}</Act>
                <Act action="distributor_doc_act" hidden={{ id: x.id, what: 'return' }} label="Send it back" quiet className="space-y-2">
                  <div><label className={lbl} htmlFor={`why-${x.id}`}>What is missing (they read it)</label><input id={`why-${x.id}`} name="reason" required maxLength={500} placeholder="The end date is cut off" className={sinput} /></div></Act>
              </div>)}
          </li>))}</ul>)}
      <details className="mt-4 border-t border-border pt-3"><summary className="min-h-11 cursor-pointer py-2 text-sm font-semibold text-black">Documents we ask for ({d.kinds.filter((k) => k.active).length})</summary>
        <p className="mb-3 text-sm text-mid">The list counts for every distributor. Never ask for an ID number.</p>
        <ul className="space-y-3">{[...d.kinds, null].map((k) => (
          <li key={k?.id ?? 'new'} className="rounded-lg bg-cream p-3">
            <Act action="distributor_doc_kind_save" hidden={k ? { id: k.id } : undefined} label={k ? 'Save' : 'Add the document'} quiet className="space-y-2">
              <div className="grid gap-2 sm:grid-cols-2">
                <div><label className={lbl} htmlFor={`kn-${k?.id ?? 'new'}`}>{k ? 'Name' : 'A new document'}</label><input id={`kn-${k?.id ?? 'new'}`} name="name" required maxLength={60} defaultValue={k?.name} className={sinput} /></div>
                <div><label className={lbl} htmlFor={`kh-${k?.id ?? 'new'}`}>What to send</label><input id={`kh-${k?.id ?? 'new'}`} name="hint" maxLength={300} defaultValue={k?.hint ?? ''} className={sinput} /></div>
                <div><label className={lbl} htmlFor={`ke-${k?.id ?? 'new'}`}>Does it end on a day?</label><select id={`ke-${k?.id ?? 'new'}`} name="needs_end" defaultValue={String(k?.needs_end ?? false)} className={sinput}><option value="true">Yes, ask for the day</option><option value="false">No</option></select></div>
                {k && <div><label className={lbl} htmlFor={`ka-${k.id}`}>On the list?</label><select id={`ka-${k.id}`} name="active" defaultValue={String(k.active)} className={sinput}><option value="true">Yes</option><option value="false">No, hide it</option></select></div>}
              </div></Act>
          </li>))}</ul>
      </details>
    </Panel></div>
  )
}
