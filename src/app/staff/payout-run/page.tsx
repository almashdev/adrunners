import Link from 'next/link'
import { redirect } from 'next/navigation'
import { Act } from '@/features/staff/Act'
import { Live } from '@/features/staff/Live'
import { ITEM_STATE, PARTY, PAY_WAY, type PayoutRuns } from '@/features/staff/payout-run'
import { Badge, day, Panel, Records, Title, when } from '@/features/staff/ui'
import { dollarsCents } from '@/lib/money'
import { door, requireStaff } from '@/server/staff'

export const dynamic = 'force-dynamic'

// The payout run (0203): everybody who is due money on one page. An Admin approves it once; each payout is then paid by its own rules.
export default async function PayoutRunPage({ searchParams }: { searchParams: Promise<{ on?: string }> }) {
  const staff = await requireStaff('/staff/payout-run')
  if (!['admin', 'finance'].includes(staff.role)) redirect('/staff')
  const [v, { on }] = await Promise.all([door<PayoutRuns>(staff, 'staff_read', 'payout_run'), searchParams])
  const kept = v.due.filter((d) => d.left_out).length
  return (
    <>
      <Live topics={['money']} />
      <Title sub="Everybody we owe, on one page: distributors, referral partners and the sales share of tips. Approving a run prepares each payout. No money leaves by itself.">Payout run</Title>
      <div className="space-y-5">
        <Panel title={`Due now: ${dollarsCents(v.total_cents)}`}>
          {v.due.length === 0 ? <p className="text-sm text-mid">Nobody is owed money now. Confirmed drops, approved fees and tips show here at once.</p> : (
            <Records id="payout-due" className="divide-y divide-border" testId="payout-due">{v.due.map((d) => (
              <li key={`${d.kind}-${d.party_id}`} data-row={d.party_id} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 py-3 first:pt-0">
                <div className="min-w-0"><p className={`break-words font-semibold ${d.left_out ? 'text-mid' : 'text-black'}`}>{d.name}: {dollarsCents(d.amount_cents)}</p>
                  <p className="break-words text-xs text-mid">{PARTY[d.kind] ?? d.kind}. {PAY_WAY[d.method ?? ''] ?? 'Another way'}{d.send_to ? ` to ${d.send_to}` : ''}.{d.kind === 'distributor' && d.tips_cents ? ` ${dollarsCents(d.tips_cents)} of it is tips.` : ''}{d.payout_id ? ' Already prepared.' : ''}{d.later_cents > 0 ? ` ${dollarsCents(d.later_cents)} more waits for the next run.` : ''}</p></div>
                <Act action="payout_run_act" hidden={{ what: d.left_out ? 'put_back' : 'leave', kind: d.kind, id: d.party_id }} label={d.left_out ? 'Put back' : 'Leave for later'} quiet />
              </li>))}</Records>)}
          {kept > 0 && <p className="mt-3 text-sm text-mid">{kept === 1 ? 'One person is' : `${kept} people are`} kept for a later run.</p>}
          {v.total_cents > 0 && <div className="mt-4 border-t border-border pt-4">{staff.role === 'admin'
            ? <Act action="payout_run_approve" hidden={{ amount_cents: String(v.total_cents) }} label={`Approve ${dollarsCents(v.total_cents)}`}><p className="mb-2 text-sm text-mid">This prepares each payout. {v.bank_on ? 'You then send each one through the bank, or by hand and record it.' : 'You then send each one by hand and record it.'}</p></Act>
            : v.asked ? <p className="text-sm text-black">An Admin has a To do to approve it.</p> : <Act action="payout_run_act" hidden={{ what: 'ask' }} label="Ask an Admin to approve it" />}</div>}
        </Panel>
        {v.runs.map((r) => (
          <div key={r.id} id={`row-${r.id}`} data-row={r.id}><Panel title={`${r.number}: ${dollarsCents(r.amount_cents)}`}>
            <p className="text-sm text-mid">Approved {when(r.approved_at)}{r.approved_by ? ` by ${r.approved_by}` : ''}. {r.items.filter((i) => i.status === 'paid').length} of {r.items.length} paid.</p>
            <details open={r.id === on || r.items.some((i) => i.status === 'prepared') || undefined}><summary className="flex min-h-11 cursor-pointer items-center text-sm font-semibold text-brand-dark">Each payout</summary>
              <ul className="divide-y divide-border">{r.items.map((i) => (
                <li key={i.id} className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 py-2 text-sm">
                  <span className="min-w-0 break-words"><Link href={i.url} className="inline-flex min-h-11 items-center font-semibold text-brand-dark underline underline-offset-2">{i.name}</Link><span className="block text-xs text-mid">{PARTY[i.kind] ?? i.kind}, {PAY_WAY[i.method ?? ''] ?? 'another way'}{i.paid_on ? `, ${day(i.paid_on)}` : ''}{i.reference ? `, ${i.reference}` : ''}{i.bank ? ', with the bank' : ''}</span></span>
                  <span className="flex items-center gap-3 font-semibold text-black">{dollarsCents(i.amount_cents)}<Badge status={i.status} word={ITEM_STATE[i.status] ?? i.status} /></span>
                </li>))}</ul></details>
          </Panel></div>))}
      </div>
    </>
  )
}
