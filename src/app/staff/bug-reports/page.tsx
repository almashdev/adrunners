import Link from 'next/link'
import { notFound } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { BUG_SEVERITY_LABEL, BUG_STATUS_LABEL } from '@almash/kit/bug-report'
import { sbtn2 } from '@/features/staff/styles'
import { Empty, Panel, Table, td, Title, when } from '@/features/staff/ui'
import { rpc } from '@/server/db'
import { door, requireStaff } from '@/server/staff'

export const metadata = { title: 'Bug reports' }
type Log = { at: string; kind: string; msg: string; url?: string; status?: number }
type Row = { id: string; number: string; status: keyof typeof BUG_STATUS_LABEL; severity: keyof typeof BUG_SEVERITY_LABEL; page_path: string; happened: string; created_at: string; reporter: { name: string } | null
  expected?: string | null; steps?: string | null; context?: Record<string, unknown>; client_logs?: Log[]; screenshots?: Array<{ path: string }>; admin_notes?: string | null; fixed_in?: string | null }
const Status = ({ s }: { s: keyof typeof BUG_STATUS_LABEL }) => <span className="inline-block whitespace-nowrap rounded-full bg-brand-light px-2.5 py-0.5 text-xs font-semibold text-brand-dark">{BUG_STATUS_LABEL[s]}</span>
const field = 'w-full rounded-lg border border-border bg-white px-3 py-2 text-sm text-black'

// Report a bug (0069, kit bug-report): an Admin sees every report and sets its status; everyone else sees their own. ?id= opens one.
export default async function BugReports({ searchParams }: { searchParams: Promise<{ id?: string }> }) {
  const sp = await searchParams
  const staff = await requireStaff('/staff/bug-reports')
  // the database rule (bug_report_staff): an Admin or the owner triages
  const isAdmin = staff.role === 'admin' || (await door<{ owner?: boolean }>(staff, 'staff_read', 'whoami')).owner === true
  if (sp.id) {
    if (!/^[0-9a-f-]{36}$/.test(sp.id)) notFound()
    const b = await rpc<Row>('bug_reports_read', { p_by: staff.id, p: { id: sp.id } }).catch(() => null)
    if (!b) notFound()
    async function save(fd: FormData) {
      'use server'
      const st = await requireStaff('/staff/bug-reports')
      await rpc('bug_report_update', { p_by: st.id, p: { id: String(fd.get('id')), status: String(fd.get('status')), note: String(fd.get('note') ?? ''), fixed_in: String(fd.get('fixed_in') ?? '') } })
      revalidatePath('/staff/bug-reports')
    }
    return (
      <>
        <p className="mb-3 text-sm"><Link href="/staff/bug-reports" className={sbtn2}>All bug reports</Link></p>
        <Title sub={`${BUG_SEVERITY_LABEL[b.severity]}, from ${b.reporter?.name ?? 'staff'}, ${when(b.created_at)}, on ${b.page_path}`}>{b.number} <Status s={b.status} /></Title>
        <div className="space-y-5">
          <Panel title="What happened">
            <p className="whitespace-pre-wrap break-words text-sm text-black">{b.happened}</p>
            {b.expected ? <p className="mt-3 whitespace-pre-wrap break-words text-sm text-black"><b>Expected:</b> {b.expected}</p> : null}
            {b.steps ? <p className="mt-3 whitespace-pre-wrap break-words text-sm text-black"><b>Steps:</b> {b.steps}</p> : null}
            {b.fixed_in ? <p className="mt-3 text-sm text-black"><b>Fixed in:</b> {b.fixed_in}</p> : null}
            {b.screenshots?.length ? <div className="mt-3 flex flex-wrap gap-3">{b.screenshots.map((_, n) => (
              // eslint-disable-next-line @next/next/no-img-element
              <a key={n} href={`/api/bug-report?id=${b.id}&n=${n}`} target="_blank" rel="noreferrer"><img src={`/api/bug-report?id=${b.id}&n=${n}`} alt={`Picture ${n + 1} of ${b.number}`} loading="lazy" className="max-h-48 max-w-full border border-border object-contain" /></a>))}</div> : null}
          </Panel>
          <Panel title="Last errors in the browser">
            {b.client_logs?.length ? <div className="overflow-x-auto"><table className="text-sm"><tbody>{b.client_logs.map((l, i) => <tr key={i}><td className="whitespace-nowrap pr-3">{when(l.at)}</td><td className="pr-3">{l.kind}{l.status ? ` ${l.status}` : ''}</td><td className="break-words">{l.msg}</td></tr>)}</tbody></table></div> : <p className="text-sm text-mid">None were recorded.</p>}
          </Panel>
          <Panel title="Browser"><pre className="whitespace-pre-wrap break-words text-xs">{JSON.stringify(b.context ?? {}, null, 2)}</pre></Panel>
          {isAdmin ? <Panel title="Triage">
            <form action={save} className="flex max-w-xl flex-col gap-3 text-sm">
              <input type="hidden" name="id" value={b.id} />
              <label className="flex flex-col gap-1">Status <select name="status" defaultValue={b.status} className={field}>{Object.entries(BUG_STATUS_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
              <label className="flex flex-col gap-1">Notes <textarea name="note" defaultValue={b.admin_notes ?? ''} maxLength={8000} rows={3} className={field} /></label>
              <label className="flex flex-col gap-1">Fixed in <input name="fixed_in" maxLength={40} defaultValue={b.fixed_in ?? ''} className={field} /></label>
              <button type="submit" className="min-h-[44px] self-start rounded-lg bg-brand px-4 font-semibold text-white">Save</button>
            </form>
          </Panel> : null}
        </div>
      </>
    )
  }
  const r = await rpc<{ reports: Row[] }>('bug_reports_read', { p_by: staff.id, p: {} })
  return (
    <>
      <Title sub={isAdmin ? 'Everything staff sent with Report a bug, newest first.' : 'The bugs you reported, newest first, and where each one stands.'}>Bug reports</Title>
      {r.reports.length ? <Table head={['Report', 'How bad', 'What happened', 'Status', 'Sent']} label="Bug reports">
        {r.reports.map((b) => <tr key={b.id}><td className={td}><Link href={`/staff/bug-reports?id=${b.id}`} className="font-medium underline">{b.number}</Link></td><td className={td}>{BUG_SEVERITY_LABEL[b.severity]}</td><td className={`${td} break-words`}>{b.happened}</td><td className={td}>{Status({ s: b.status })}</td><td className={`${td} whitespace-nowrap`}>{when(b.created_at)}</td></tr>)}
      </Table> : <Empty>No bug reports yet. Press Report a bug on a page that looks wrong.</Empty>}
    </>
  )
}
