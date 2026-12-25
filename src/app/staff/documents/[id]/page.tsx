import Link from 'next/link'
import { notFound } from 'next/navigation'
import { CopyLink } from '@/features/documents/CopyLink'
import { DocEditor } from '@/features/documents/DocEditor'
import { PlacedPages } from '@/features/documents/PlacedPages'
import { PARTY_WORD, STATE_WORD, type DocView } from '@/features/documents/model'
import { FIND } from '@/features/documents/words'
import { Act } from '@/features/staff/Act'
import { Live } from '@/features/staff/Live'
import { NotForRole } from '@/features/staff/NotForRole'
import { sbtn, sinput } from '@/features/staff/styles'
import { Badge, day, when } from '@/features/staff/ui'
import { Refusal } from '@/server/db'
import { door, requireStaff } from '@/server/staff'

const link = 'font-semibold text-brand-dark underline underline-offset-2'

export default async function DocumentPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const staff = await requireStaff(`/staff/documents/${id}`)
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound()
  if (staff.role === 'finance') return <NotForRole title="Document to sign" who="Sales and Operations" />
  // a document of another desk is "not found" for this role: the database says so
  const d = await door<DocView>(staff, 'staff_read', 'sign_doc', { id }).catch((e) => { if (e instanceof Refusal) return null; throw e })
  if (!d) notFound()
  const waits = d.state === 'sent' || d.state === 'opened', again = d.state === 'withdrawn' || d.state === 'expired'
  const steps: Array<[string, string]> = [['Uploaded', `${when(d.created_at)}${d.by ? ` by ${d.by}` : ''}`], ['Sent', when(d.sent_at)], ['Opened', when(d.opened_at)], ['Signed', when(d.signed_at)], ['Withdrawn', d.withdrawn_at ? `${when(d.withdrawn_at)}${d.withdrawn_why ? `: ${d.withdrawn_why}` : ''}` : ''], [d.state === 'expired' ? 'Link ended' : 'Link works until', waits || d.state === 'expired' ? day(d.expires_at) : '']]
  const withdraw = (
    <details><summary className="min-h-[44px] cursor-pointer py-2 text-sm font-semibold text-brand-dark">{d.state === 'draft' ? 'Take this draft away' : 'Withdraw it'}</summary>
      <Act action="sign_doc_act" hidden={{ id: d.id, what: 'withdraw' }} label={d.state === 'draft' ? 'Take it away' : 'Withdraw'} quiet className="space-y-2">
        {d.state !== 'draft' && <><label className="block text-xs font-semibold text-mid" htmlFor="wd-note">Why, for our own record (optional)</label><input id="wd-note" name="note" maxLength={300} className={sinput} /><p className="text-sm text-mid">The link stops at once and shows nothing.</p></>}
      </Act></details>)
  return (
    <>
      {d.state !== 'draft' && <Live topics={['sign_docs']} />}
      <p className="mb-2 text-sm"><Link href="/staff/documents" className="text-brand-dark underline underline-offset-2">All documents to sign</Link></p>
      <h1 className="break-words font-display text-2xl font-extrabold tracking-tight text-black">{d.title}</h1>
      <p className="mb-5 mt-1 flex flex-wrap items-center gap-2 text-sm text-mid"><Badge status={d.state} word={STATE_WORD[d.state]} /><span>{d.number}, for {d.signer_name}{d.party_kind === 'other' ? '' : `, ${PARTY_WORD[d.party_kind].toLowerCase()}`}</span></p>
      {d.state === 'draft' ? (
        <div className="space-y-5"><DocEditor key={d.id} doc={d} find={FIND[staff.role]!} />{withdraw}</div>
      ) : (
        <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
          <div className="order-2 min-w-0 lg:order-1"><PlacedPages url={`/api/staff/sign-doc/${d.id}`} fields={waits ? d.fields : []} /></div>
          <section aria-labelledby="doc-next" className="order-1 space-y-4 rounded-xl border-2 border-brand-dark bg-white p-4 lg:order-2" data-testid="doc-next">
            <h2 id="doc-next" className="font-display text-lg font-bold text-black">{waits ? 'Waiting for their signature' : again ? 'Not signed' : 'Signed'}</h2>
            {d.state === 'signed' && (d.signed_file ? <a href={`/api/documents/${d.signed_file}`} className={`${sbtn} min-h-[44px]`}>Download the signed PDF</a> : <p role="status" className="text-sm text-mid">The signed PDF is being made. It shows here in a minute.</p>)}
            {waits && (d.can_remind ? <Act action="sign_doc_act" hidden={{ id: d.id, what: 'remind' }} label="Send a reminder" /> : <p className="text-sm text-mid">They got an email today. You can remind them tomorrow.</p>)}
            {waits && <CopyLink id={d.id} />}
            {again && <Act action="sign_doc_act" hidden={{ id: d.id, what: 'reopen' }} label="Change it and send again" />}
            {waits && withdraw}
            <dl className="space-y-1 border-t border-border pt-3 text-sm">{steps.filter(([, v]) => v).map(([k, v]) => <div key={k} className="flex flex-wrap justify-between gap-x-3"><dt className="text-mid">{k}</dt><dd className="min-w-0 break-words text-black">{v}</dd></div>)}
              <div className="flex flex-wrap justify-between gap-x-3"><dt className="text-mid">Email</dt><dd className="min-w-0 break-all text-black">{d.signer_email}</dd></div></dl>
            {d.after_note && <p className="text-sm text-mid">Once signed: {d.after_note}</p>}
            {waits && <p className="text-sm text-mid"><a href={`/api/staff/sign-doc/${d.id}`} className={link}>Download the PDF as sent</a></p>}
          </section>
        </div>)}
    </>
  )
}
