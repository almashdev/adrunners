import Link from 'next/link'
import { redirect } from 'next/navigation'
import { GIFT_MOVE } from '@/features/pay/gift-words'
import { Act } from '@/features/staff/Act'
import { Live } from '@/features/staff/Live'
import { SideMoney, type SidePay } from '@/features/staff/SideMoney'
import { sinput } from '@/features/staff/styles'
import { Badge, day, Empty, Panel, Records, Title, when } from '@/features/staff/ui'
import { dollarsCents } from '@/lib/money'
import type { GiftPage } from '@/server/account'
import { door, requireStaff } from '@/server/staff'

export const dynamic = 'force-dynamic'
type Row = Omit<GiftPage, 'token' | 'code'> & SidePay & { id: string; buyer_email: string; code_end: string; close_reason: string | null }
interface View { on: boolean; unused_cents: number; books_cents: number; rows: Row[] }
const lbl = 'text-xs font-semibold uppercase tracking-wide text-mid'

// Gift cards (0196): every card, what is left on it, and what we owe on them together. Staff never see a whole code.
export default async function GiftCardsStaff() {
  const staff = await requireStaff('/staff/gift-cards')
  if (!['admin', 'finance'].includes(staff.role)) redirect('/staff')
  const v = await door<View>(staff, 'staff_read', 'gift_cards')
  return (
    <>
      <Live topics={['money']} />
      <Title sub={v.on ? 'On sale on the website and in the app.' : 'Not on sale. An Admin turns them on under Settings, Payments.'}>Gift cards</Title>
      <div className="space-y-5">
        <Panel title="Not used yet"><p className="text-sm text-black" data-testid="gift-owed"><b>{dollarsCents(v.unused_cents)}</b> is on gift cards. We owe it until it is used: it is counted as income only then.</p>
          {v.books_cents !== v.unused_cents && <p className="mt-1 text-sm text-mid">The books show {dollarsCents(v.books_cents)} on account 2300. They catch up within a few minutes.</p>}</Panel>
        {v.rows.length === 0 ? <Empty>No gift cards yet.</Empty> : (
          <Records id="gifts" className="space-y-3">{v.rows.map((g) => (
            <li key={g.id} id={g.number} className="scroll-mt-20 rounded-xl border border-border bg-white p-5" data-testid="gift-row">
              <div className="flex flex-wrap items-baseline justify-between gap-2"><h2 className="font-display text-lg font-bold text-black">{g.number}</h2><Badge status={g.held ? 'paused' : g.status} word={g.held ? 'On hold' : g.status === 'active' && !g.balance_cents ? 'Used up' : undefined} /></div>
              <p className="mt-1 break-words text-sm text-black"><b>{dollarsCents(g.balance_cents)}</b> left of {dollarsCents(g.amount_cents)}. From {g.buyer_name} ({g.buyer_email}){g.to_email || g.to_name ? `, for ${[g.to_name, g.to_email ? `(${g.to_email})` : null].filter(Boolean).join(' ')}` : ''}.</p>
              <p className="text-xs text-mid">Ordered {day(g.created_at)}. The code ends in {g.code_end}.{g.send_on ? ` Goes out ${day(g.send_on)}.` : ''}{g.close_reason ? ` Closed: ${g.close_reason}` : ''}</p>
              {g.etransfer?.status === 'waiting' && <p className="mt-2 text-sm text-black">They say an e-Transfer is on its way. Answer it on <Link href="/staff/reconciliation" className="text-brand-dark underline underline-offset-2">Reconciliation</Link>.</p>}
              <div className="mt-3 max-w-xl space-y-3">
                <SideMoney s={g} number={g.number} owed={g.owed_cents} admin={staff.role === 'admin'} refund={g.extra_cents > 0 ? { cents: 0, whole: false, what: 'Send back what was too much' } : g.status === 'active' && g.balance_cents === g.amount_cents ? { cents: g.balance_cents, whole: true, what: 'Refund this unused card' } : g.status === 'waiting' ? { cents: 0, whole: false, what: 'Send back what was paid' } : null} />
                {g.moves.some((m) => m.kind !== 'load') && <ul className="space-y-1 text-sm text-mid">{g.moves.map((m) => <li key={m.at + m.kind}>{when(m.at)}: {GIFT_MOVE[m.kind]}, {dollarsCents(m.cents)}. {dollarsCents(m.left_cents)} left.</li>)}</ul>}
                {g.status === 'active' && g.balance_cents > 0 && <details><summary className="min-h-[44px] cursor-pointer py-2.5 text-sm font-semibold text-brand-dark">Send the card again</summary>
                  <Act action="gift_act" hidden={{ id: g.id, what: 'send' }} label="Email the card" quiet className="space-y-2"><label className={lbl} htmlFor={`ge_${g.id}`}>To</label><input id={`ge_${g.id}`} name="to_email" type="email" required maxLength={200} defaultValue={g.to_email ?? g.buyer_email} className={sinput} /><p className="text-xs text-mid">Whoever has the code can use it. Check the address with the buyer first.</p></Act></details>}
                {g.status === 'waiting' && !g.payments.some((y) => y.status === 'succeeded' && y.cents > y.refunded_cents) && <details><summary className="min-h-[44px] cursor-pointer py-2.5 text-sm font-semibold text-brand-dark">Close this order</summary>
                  <Act action="gift_act" hidden={{ id: g.id, what: 'cancel' }} label="Close it" quiet className="space-y-2"><label className={lbl} htmlFor={`gc_${g.id}`}>Why</label><input id={`gc_${g.id}`} name="reason" required minLength={3} maxLength={300} className={sinput} /></Act></details>}
              </div>
            </li>))}</Records>)}
      </div>
    </>
  )
}
