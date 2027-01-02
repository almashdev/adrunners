import Link from 'next/link'
import { Fragment } from 'react'
import { Act } from '@/features/staff/Act'
import { sbtn2, sinput } from '@/features/staff/styles'
import { Live } from '@/features/staff/Live'
import { Badge, Empty, Panel, Table, td, Title, when } from '@/features/staff/ui'
import { door, requireStaff } from '@/server/staff'

interface Row { id: string; created_at: string; kind: string; body: string; status: 'open' | 'resolved'; resolution: string | null; run_date: string | null; booking_id: string | null; number: string | null; reporter: string | null; by_advertiser: boolean; answer: string | null
  stage: Stage; told: boolean; distributor_id: string | null; distributor: string | null; distributors: Array<{ id: string; name: string }>; notes: Array<{ id: string; at: string; by: string | null; stage: Stage; body: string | null; to_advertiser: string | null; to_distributor: string | null }> }
type Stage = keyof typeof STAGE
const KIND: Record<string, string> = { missed_doors: 'Missed doors', complaint: 'Complaint', damaged: 'Damaged', safety: 'Safety', other: 'Other' }
const STAGE = { new: 'New', looking: 'Looking into it', waiting: 'Waiting for an answer', fixing: 'Putting it right', settled: 'Settled' } as const
const lbl = 'block text-xs font-semibold text-mid'
export const dynamic = 'force-dynamic'

// Problems on a run or a slot: any staff member records one, Operations and Admin settle it with a note.
export default async function Incidents() {
  const staff = await requireStaff('/staff/incidents')
  const d = await door<{ open: number; rows: Row[] }>(staff, 'staff_read', 'incidents')
  const canResolve = staff.role === 'admin' || staff.role === 'ops'
  const canAdd = staff.role !== 'finance'
  return (
    <>
      <Live topics={['runs']} />
      <Title sub={d.open ? `${d.open} open. Operations and Admin settle each one with a note.` : 'Nothing is open. Record anything that went wrong on a run.'}>Incidents</Title>
      <div className="grid items-start gap-5 [&>*]:min-w-0 lg:grid-cols-[minmax(0,1fr)_340px]">
        <Panel title="Newest first">
          {d.rows.length === 0 ? <Empty>No incidents recorded.</Empty> : (
            <Table head={['When', 'What', 'Request', 'Said', 'State']} label="Incidents" list={{ filters: ['What'] }}>
              {d.rows.map((i) => (
                <tr key={i.id} id={`i-${i.id}`} data-testid="incident-row" className="scroll-mt-28 border-t border-border target:bg-amber-50">
                  <td className={td}>{when(i.created_at)}<span className="block text-xs text-mid">{i.reporter}</span></td>
                  <td className={td}>{KIND[i.kind] ?? i.kind}</td>
                  <td className={td}>{i.booking_id ? <Link className="underline" href={`/staff/bookings/${i.booking_id}`}>{i.number}</Link> : ''}</td>
                  <td className={td}>{i.body}
                    {i.distributor ? <span className="block text-xs text-mid">Distributor: {i.distributor}</span> : null}
                    {i.resolution ? <span className="block text-xs text-mid">Settled: {i.resolution}</span> : null}{i.answer ? <span className="block text-xs text-mid">The advertiser read: {i.answer}</span> : null}
                    {i.notes.length > 0 ? <ul className="mt-2 space-y-1.5 border-l-2 border-border pl-3 text-xs text-mid" data-testid="incident-notes">{i.notes.map((n) => (
                      <li key={n.id}><b className="text-black">{STAGE[n.stage]}</b>, {when(n.at)}{n.by ? `, ${n.by}` : ''}
                        {([['For the team', n.body], ['To the advertiser', n.to_advertiser], ['To the distributor', n.to_distributor]] as const).map(([k, v]) => (v ? <Fragment key={k}><br />{k}: <span className="whitespace-pre-wrap text-black">{v}</span></Fragment> : null))}</li>))}</ul> : null}</td>
                  <td className={td}><Badge status={i.status === 'resolved' ? 'done' : i.stage === 'new' ? 'new' : 'waiting'} word={STAGE[i.stage]} />
                    {i.status === 'open' && canResolve ? <div className="mt-2 space-y-2 sm:min-w-64">
                      <details><summary className={`${sbtn2} cursor-pointer list-none`}>Add an update</summary>
                        <Act action="incident_step" hidden={{ id: i.id }} label="Save the update" className="mt-2 space-y-2">
                          <label className={lbl}>Where it stands<select name="stage" defaultValue={i.stage} className={sinput}>{(['new', 'looking', 'waiting', 'fixing'] as const).map((k) => <option key={k} value={k}>{STAGE[k]}</option>)}</select></label>
                          <label className={lbl}>Note for the team only<textarea name="note" rows={2} maxLength={2000} className={`${sinput} py-2`} /></label>
                          {i.booking_id ? <label className={lbl}>What the advertiser reads (empty: nobody is told)<textarea name="tell_advertiser" rows={2} maxLength={1000} className={`${sinput} py-2`} /></label> : null}
                          {i.distributors.length > 0 ? <><label className={lbl}>Distributor it concerns<select name="distributor_id" defaultValue={i.distributor_id ?? ''} className={sinput}><option value="">Nobody</option>{i.distributors.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select></label>
                            <label className={lbl}>What the distributor reads (empty: nobody is told)<textarea name="tell_distributor" rows={2} maxLength={1000} className={`${sinput} py-2`} /></label></> : null}
                        </Act></details>
                      <details><summary className={`${sbtn2} cursor-pointer list-none`}>Settle it</summary>
                        <Act action="incident_resolve" hidden={{ id: i.id }} label="Settle" className="mt-2 space-y-2">
                          <label className={lbl}>{i.told ? 'Note for the team' : 'How it was settled'}<input name="resolution" maxLength={2000} className={sinput} /></label>
                          {i.told ? <label className={lbl}>What the advertiser reads<textarea name="answer" required minLength={3} maxLength={1000} rows={3} className={`${sinput} py-2`} /></label> : null}
                        </Act></details></div> : null}</td>
                </tr>))}
            </Table>)}
        </Panel>
        {canAdd ? (
          <Panel title="Record an incident">
            <Act action="incident_add" label="Record" className="space-y-3">
              <div><label className="text-xs font-semibold uppercase tracking-wide text-mid" htmlFor="kind">What kind</label>
                <select id="kind" name="kind" className={sinput} defaultValue="other">{Object.entries(KIND).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
              <div><label className="text-xs font-semibold uppercase tracking-wide text-mid" htmlFor="number">Request number (optional)</label><input id="number" name="number" maxLength={20} className={sinput} /></div>
              <div><label className="text-xs font-semibold uppercase tracking-wide text-mid" htmlFor="body">What happened</label><textarea id="body" name="body" rows={4} maxLength={4000} className={sinput} /></div>
            </Act>
          </Panel>) : null}
      </div>
    </>
  )
}
