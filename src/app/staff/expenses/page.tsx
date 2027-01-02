import { isoDay } from '@almash/kit/time'
import { redirect } from 'next/navigation'
import { Act } from '@/features/staff/Act'
import { PAY_WAY } from '@/features/staff/payout-run'
import { ReceiptUpload } from '@/features/staff/ReceiptUpload'
import { sinput } from '@/features/staff/styles'
import { Live } from '@/features/staff/Live'
import { day, Empty, Panel, Records, Title } from '@/features/staff/ui'
import { dollarsCents } from '@/lib/money'
import { door, requireStaff } from '@/server/staff'

export const dynamic = 'force-dynamic'
interface Row { id: string; number: string; supplier: string; account: string; note: string | null; amount_cents: number; tax_cents: number; spent_on: string; monthly: boolean; paid_by: string | null; pay_back: boolean; back_on: string | null; back_method: string | null; back_reference: string | null; receipt: string | null; void_reason: string | null; recorded_by: string | null }
interface View { month_cents: number; back_cents: number; no_receipt: number; accounts: Array<{ code: string; name: string }>; people: Array<{ id: string; name: string }>; rows: Row[]
  plans: Array<{ id: string; supplier: string; account: string; amount_cents: number; tax_cents: number; paid_by: string | null; pay_back: boolean; next_on: string }> }
const lbl = 'mb-1 block text-xs font-semibold text-mid'
const tick = 'flex min-h-11 items-center gap-3 text-sm text-black'

// Expenses (0209): a cost or a subscription with its receipt, who paid and whether they get it back. Each posts to the books once.
export default async function ExpensesPage({ searchParams }: { searchParams: Promise<{ on?: string }> }) {
  const staff = await requireStaff('/staff/expenses')
  if (!['admin', 'finance'].includes(staff.role)) redirect('/staff')
  const [v, { on }] = await Promise.all([door<View>(staff, 'staff_read', 'expenses'), searchParams]), today = isoDay(new Date())
  return (
    <>
      <Live topics={['money']} />
      <Title sub="Software, fuel, supplies: each cost once, with its receipt.">Expenses</Title>
      <div className="space-y-5">
        <dl className="grid gap-3 sm:grid-cols-3">{([['This month', dollarsCents(v.month_cents)], ['To pay back to our team', dollarsCents(v.back_cents)], ['Waiting for a receipt', String(v.no_receipt)]] as const).map(([k, x]) => <div key={k} className="rounded-xl border border-border bg-white p-4"><dt className="text-sm text-mid">{k}</dt><dd className="font-display text-2xl font-extrabold text-black">{x}</dd></div>)}</dl>
        <Panel title="Record an expense">
          <Act action="expense_add" label="Record it" className="grid gap-3 sm:grid-cols-2">
            <div><label className={lbl} htmlFor="ex_s">Who was paid</label><input id="ex_s" name="supplier" required maxLength={120} className={sinput} /></div>
            <div><label className={lbl} htmlFor="ex_a">What it was for</label><select id="ex_a" name="account" required defaultValue="" className={sinput}><option value="" disabled>Choose one</option>{v.accounts.map((a) => <option key={a.code} value={a.code}>{a.name}</option>)}</select></div>
            <div><label className={lbl} htmlFor="ex_m">Amount with HST, in Canadian dollars</label><input id="ex_m" name="amount" inputMode="decimal" required className={sinput} /></div>
            <div><label className={lbl} htmlFor="ex_t">HST in it (0 when there is none)</label><input id="ex_t" name="tax" inputMode="decimal" required className={sinput} /></div>
            <div><label className={lbl} htmlFor="ex_d">Paid on</label><input id="ex_d" name="spent_on" type="date" required defaultValue={today} className={sinput} /></div>
            <div><label className={lbl} htmlFor="ex_p">Who paid</label><select id="ex_p" name="paid_by" className={sinput}><option value="">The company</option>{v.people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></div>
            <div className="sm:col-span-2"><label className={lbl} htmlFor="ex_n">Note</label><input id="ex_n" name="note" maxLength={300} className={sinput} /></div>
            <div className="sm:col-span-2"><label className={tick}><input type="checkbox" name="pay_back" className="size-5" />Pay this person back</label>
              <label className={tick}><input type="checkbox" name="monthly" className="size-5" />It is a subscription: record it each month on this day</label>
              <label className={tick}><input type="checkbox" name="anyway" className="size-5" />Record it anyway, when the same amount is on record for this day</label></div>
          </Act>
        </Panel>
        {v.plans.length > 0 && <Panel title="Subscriptions"><Records id="plans" className="divide-y divide-border" testId="plans">{v.plans.map((w) => (
          <li key={w.id} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 py-3 first:pt-0"><div className="min-w-0"><p className="break-words font-semibold text-black">{w.supplier}: {dollarsCents(w.amount_cents)} a month</p>
            <p className="text-xs text-mid">{w.account}. {w.paid_by ? `Paid by ${w.paid_by}${w.pay_back ? ', paid back each time' : ''}` : 'Paid by the company'}. Next on {day(w.next_on)}.</p></div>
            <Act action="expense_plan_end" hidden={{ id: w.id }} label="It ended" quiet /></li>))}</Records></Panel>}
        {v.rows.length === 0 ? <Empty>No expenses yet. Each one shows here with its receipt.</Empty> : (
          <Records id="expenses" className="space-y-3" testId="expenses">{v.rows.map((e) => (
            <li key={e.id} id={`row-${e.id}`} data-row={e.id} className="rounded-xl border border-border bg-white p-4">
              <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-1"><div className="min-w-0"><h2 className={`break-words font-display text-lg font-bold ${e.void_reason ? 'text-mid line-through' : 'text-black'}`}>{e.supplier}</h2>
                <p className="break-words text-sm text-mid">{e.number}, {day(e.spent_on)}. {e.account}{e.monthly ? ', each month' : ''}. {e.paid_by ? `Paid by ${e.paid_by}` : 'Paid by the company'}.{e.note ? ` ${e.note}` : ''}</p></div>
                <div className="text-right"><p className="font-display text-lg font-extrabold text-black">{dollarsCents(e.amount_cents)}</p><p className="text-xs text-mid">{dollarsCents(e.tax_cents)} of it is HST</p></div></div>
              {e.void_reason ? <p className="mt-1 text-sm text-black">Taken back: {e.void_reason}</p> : <>
                {e.back_on ? <p className="mt-1 text-sm text-black">Paid back on {day(e.back_on)}, {PAY_WAY[e.back_method ?? ''] ?? 'another way'}{e.back_reference ? `, ${e.back_reference}` : ''}.</p> : e.pay_back && <p className="mt-1 text-sm font-semibold text-black">To pay back to {e.paid_by}.{staff.role === 'admin' ? '' : ' An Admin has a To do for it.'}</p>}
                {e.receipt ? <a href={`/api/expense-receipt/${e.id}`} className="inline-flex min-h-11 items-center text-sm font-semibold text-brand-dark underline underline-offset-4">Open the receipt</a> : <div className="mt-3"><ReceiptUpload id={e.id} has={false} /></div>}
                {staff.role === 'admin' && e.pay_back && !e.back_on && <details open={e.id === on || undefined}><summary className="flex min-h-11 cursor-pointer items-center text-sm font-semibold text-brand-dark">Record it as paid back</summary>
                  <Act action="expense_paid_back" hidden={{ id: e.id }} label="Record it" className="grid items-end gap-3 sm:grid-cols-4">
                    <div><label className={lbl} htmlFor={`w_${e.id}`}>How</label><select id={`w_${e.id}`} name="method" className={sinput}>{Object.entries(PAY_WAY).map(([k, x]) => <option key={k} value={k}>{x}</option>)}</select></div>
                    <div><label className={lbl} htmlFor={`f_${e.id}`}>Reference</label><input id={`f_${e.id}`} name="reference" maxLength={120} className={sinput} /></div>
                    <div><label className={lbl} htmlFor={`o_${e.id}`}>Sent on</label><input id={`o_${e.id}`} name="paid_on" type="date" max={today} defaultValue={today} className={sinput} /></div></Act></details>}
                {!e.back_on && <details><summary className="flex min-h-11 cursor-pointer items-center text-sm font-semibold text-brand-dark">{e.receipt ? 'Change the receipt or take it back' : 'Take it back'}</summary><div className="space-y-4 pb-2">{e.receipt && <ReceiptUpload id={e.id} has />}
                  <Act action="expense_void" hidden={{ id: e.id }} label="Take this expense back" quiet className="grid gap-2 sm:max-w-md"><label className={lbl} htmlFor={`v_${e.id}`}>Why (the books take it out again)</label><input id={`v_${e.id}`} name="reason" required minLength={3} maxLength={300} className={sinput} /></Act></div></details>}
              </>}
            </li>))}</Records>)}
      </div>
    </>
  )
}
