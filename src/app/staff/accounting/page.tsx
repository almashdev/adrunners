import Link from 'next/link'
import { Act } from '@/features/staff/Act'
import { sinput } from '@/features/staff/styles'
import { ExportLink } from '@/features/staff/ExportLink'
import { Live } from '@/features/staff/Live'
import { Panel, Table, Title, day, td } from '@/features/staff/ui'
import { VIEWS, isDay, isView, ledgerTables } from '@/features/staff/ledger'
import { door, requireStaff } from '@/server/staff'

// Accounting (the in-house ledger): every money event is posted as a balanced entry within a minute. Finance and Admin
// read the trial balance, profit and loss, balance sheet, general ledger, GST/HST return and what is owed to
// distributors, write manual entries, close months and download any view as CSV or PDF for the accountant.
export const dynamic = 'force-dynamic'
type R = Record<string, unknown>
const LINES = [1, 2, 3, 4]
const lbl = 'text-xs font-semibold uppercase tracking-wide text-mid'

export default async function Accounting({ searchParams }: { searchParams: Promise<{ view?: string; from?: string; to?: string; account?: string }> }) {
  const staff = await requireStaff('/staff/accounting')
  const sp = await searchParams
  const view = isView(sp.view ?? '') ? sp.view! : 'tb'
  const q = { view, ...(isDay(sp.from ?? '') ? { from: sp.from } : {}), ...(isDay(sp.to ?? '') ? { to: sp.to } : {}), ...(sp.account && /^\d{4}$/.test(sp.account) ? { account: sp.account } : {}) }
  let d: R | null = null, error = ''
  try { d = await door<R>(staff, 'staff_read', 'accounting', q) } catch (e) { error = e instanceof Error ? e.message : 'The books could not be read.' }
  const qs = (k: string, more: Record<string, string> = {}) => new URLSearchParams({ view: k, from: String(d?.from ?? ''), to: String(d?.to ?? ''), ...more }).toString()
  const accounts = Array.isArray(d?.accounts) ? (d.accounts as Array<{ code: string; name: string }>) : []
  const periods = Array.isArray(d?.periods) ? (d.periods as Array<{ month: string; closed_at: string; by: string | null }>) : []
  return (
    <>
      <Live topics={['settings']} />
      <Title sub={`AdRunners keeps its own books. Every payment, refund, payout and chargeback is posted as a balanced entry within a minute, once. Amounts are in ${String(d?.currency ?? 'CAD')}.`}>Accounting</Title>
      <nav className="mb-4 flex flex-wrap gap-2" aria-label="Accounting views">
        {Object.entries(VIEWS).map(([k, label]) => <Link key={k} href={`/staff/accounting?${qs(k)}`} aria-current={k === view ? 'page' : undefined}
          className={`inline-flex min-h-[40px] items-center rounded-lg px-3 text-sm font-semibold ${k === view ? 'bg-brand-dark text-white' : 'border border-border bg-white text-black'}`}>{label}</Link>)}
      </nav>
      <form method="get" action="/staff/accounting" className="mb-4 flex flex-wrap items-end gap-3">
        <input type="hidden" name="view" value={view} />
        {view === 'tb' || view === 'bs' ? null : <div><label className={lbl} htmlFor="a_from">From</label><input id="a_from" type="date" name="from" defaultValue={String(d?.from ?? '')} className={sinput} /></div>}
        <div><label className={lbl} htmlFor="a_to">{view === 'tb' || view === 'bs' ? 'As of' : 'To'}</label><input id="a_to" type="date" name="to" defaultValue={String(d?.to ?? '')} className={sinput} /></div>
        {view === 'gl' ? <div><label className={lbl} htmlFor="a_acct">Account (blank: all)</label><input id="a_acct" name="account" inputMode="numeric" maxLength={4} defaultValue={sp.account ?? ''} placeholder="4000" className={sinput} /></div> : null}
        <button className="inline-flex min-h-[40px] items-center rounded-lg bg-brand-dark px-4 text-sm font-semibold text-white">Show</button>
        {d ? <>
          <a className="inline-flex min-h-[40px] items-center rounded-lg border border-border bg-white px-4 text-sm font-semibold" href={`/staff/accounting/export?${qs(view, { format: 'csv', ...(sp.account ? { account: sp.account } : {}) })}`} data-testid="ledger-csv">Download CSV</a>
          <a className="inline-flex min-h-[40px] items-center rounded-lg border border-border bg-white px-4 text-sm font-semibold" href={`/staff/accounting/export?${qs(view, { format: 'pdf', ...(sp.account ? { account: sp.account } : {}) })}`}>Download PDF</a></> : null}
      </form>
      <ExportLink kind="payments" role={staff.role} />
      {error ? <p role="alert" className="mb-4 rounded-lg bg-red-50 p-3 text-sm font-semibold text-red-800">{error}</p> : null}
      {d && Number(d.problems) > 0 ? <p role="alert" className="mb-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">{Number(d.problems)} money events could not be posted. They are on the to do list for Finance.</p> : null}
      <div className="space-y-5">
        {d ? ledgerTables(d).map((x) => (
          <Panel key={x.title} title={x.title}>
            <Table label={x.title} head={x.head}>
              {x.rows.length === 0 ? <tr><td className={td} colSpan={x.head.length}>Nothing in this period.</td></tr>
                : x.rows.map((r, i) => <tr key={i} className="border-t border-border">{r.map((c, j) => <td key={j} className={td}>{c}</td>)}</tr>)}
            </Table>
          </Panel>)) : null}
        {d && view === 'journal' ? <>
          <Panel title="Write a manual entry">
            <p className="mb-3 text-sm text-mid">For what the platform does not post itself: bank fees, printer bills (5100), distributor pay (5110), HST paid on bills (1300), a remittance to the CRA, an opening balance. Debits must equal credits. Entries are never changed; reverse one instead.</p>
            <Act action="ledger_entry" label="Post the entry" className="space-y-3">
              <div className="grid gap-2 sm:grid-cols-3">
                <div><label className={lbl} htmlFor="e_on">Date</label><input id="e_on" type="date" name="posted_on" className={sinput} /></div>
                <div><label className={lbl} htmlFor="e_memo">What it is for</label><input id="e_memo" name="memo" required minLength={2} maxLength={300} className={sinput} /></div>
                <div><label className={lbl} htmlFor="e_ref">Reference (optional)</label><input id="e_ref" name="ref" maxLength={80} className={sinput} /></div>
              </div>
              {LINES.map((i) => (
                <div className="grid gap-2 sm:grid-cols-3" key={i}>
                  <div><label className={lbl} htmlFor={`e_a${i}`}>Account {i}</label><select id={`e_a${i}`} name={`account_${i}`} defaultValue="" className={sinput}><option value="">None</option>{accounts.map((a) => <option key={a.code} value={a.code}>{a.code} {a.name}</option>)}</select></div>
                  <div><label className={lbl} htmlFor={`e_d${i}`}>Debit {i}</label><input id={`e_d${i}`} name={`debit_${i}`} inputMode="decimal" className={sinput} /></div>
                  <div><label className={lbl} htmlFor={`e_c${i}`}>Credit {i}</label><input id={`e_c${i}`} name={`credit_${i}`} inputMode="decimal" className={sinput} /></div>
                </div>))}
            </Act>
          </Panel>
          <Panel title="Reverse a manual entry">
            <Act action="ledger_entry" hidden={{ action: 'reverse' }} label="Reverse it" className="flex flex-wrap items-end gap-3">
              <div><label className={lbl} htmlFor="r_id">Entry number</label><input id="r_id" name="id" inputMode="numeric" required className={sinput} /></div>
            </Act>
          </Panel>
          <Panel title="Close a month">
            <p className="mb-3 text-sm text-mid">A closed month takes no manual entries; anything the platform posts for it lands on the first open day after. Close a month once the bank and Airwallex statements match.</p>
            <Act action="ledger_period" label="Close the month" className="flex flex-wrap items-end gap-3">
              <div><label className={lbl} htmlFor="c_m">Month (any day in it)</label><input id="c_m" type="date" name="month" required className={sinput} /></div>
            </Act>
            <Table label="Closed months" head={['Month', 'Closed', 'By']}>
              {periods.length === 0 ? <tr><td className={td} colSpan={3}>No month is closed yet.</td></tr>
                : periods.map((p) => <tr key={p.month} className="border-t border-border"><td className={td}>{String(p.month).slice(0, 7)}</td><td className={td}>{day(p.closed_at)}</td><td className={td}>{p.by ?? ''}</td></tr>)}
            </Table>
            {staff.role === 'admin' && periods.length ? (
              <Act action="ledger_period" hidden={{ action: 'reopen' }} label="Reopen" quiet className="mt-3 flex flex-wrap items-end gap-3">
                <div><label className={lbl} htmlFor="o_m">Month</label><select id="o_m" name="month" className={sinput}>{periods.map((p) => <option key={p.month} value={p.month}>{String(p.month).slice(0, 7)}</option>)}</select></div>
              </Act>) : null}
          </Panel>
        </> : null}
      </div>
    </>
  )
}
