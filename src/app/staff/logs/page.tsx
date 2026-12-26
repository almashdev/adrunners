import { CATALOGUE, isEmailCode } from '@/emails/catalogue'
import Link from 'next/link'
import { Live } from '@/features/staff/Live'
import { Badge, Empty, Panel, Records, Table, td, Title, when } from '@/features/staff/ui'
import { door, requireStaff } from '@/server/staff'

interface Logs { activity: Array<{ at: string; kind: string; summary: string; url: string | null; by: string | null }>
  bugs: Array<{ id: string; number: string; at: string; page: string | null; body: string; status: string; by: string | null }>
  errors: Array<{ at: string; path: string | null; message: string; count: number }>
  emails: Array<{ at: string; code: string | null; status: string; provider: string | null; attempts: number; error: string | null }> }

// Logs for every staff role: what happened, problems staff reported, errors browsers hit, and the email outbox.
// Email rows show the template and the outcome, never the address.
export default async function LogsPage() {
  const staff = await requireStaff('/staff/logs')
  const l = await door<Logs>(staff, 'staff_read', 'logs')
  return (
    <>
      <Live topics={['activity', 'logs']} />
      <Title sub="Newest first. Admins triage bug reports on the Bug reports page.">Logs</Title>
      <div className="space-y-5">
        <Panel title="Activity">
          {l.activity.length === 0 ? <Empty>Nothing yet.</Empty> : (
            <Records id="activity" className="divide-y divide-border">{l.activity.map((a, i) => <li key={i} className="py-2 text-sm">{a.url ? <Link href={a.url} className="font-medium text-black underline underline-offset-2">{a.summary}</Link> : <span className="text-black">{a.summary}</span>}<p className="text-xs text-mid">{when(a.at)}{a.by ? `, ${a.by}` : ''}</p></li>)}</Records>)}
        </Panel>
        <Panel title="Bug reports">
          {l.bugs.length === 0 ? <p className="text-sm text-mid">No reports. Use "Report a bug" in the header of any page.</p> : (
            <Records id="bugs" className="divide-y divide-border" testId="bug-list">{l.bugs.map((b) => (
              <li key={b.id} className="flex flex-wrap items-start justify-between gap-3 py-2 text-sm">
                <div><p className="whitespace-pre-wrap text-black"><Link href={`/staff/bug-reports?id=${b.id}`} className="font-medium underline">{b.number}</Link> {b.body}</p><p className="text-xs text-mid">{b.by ?? 'Staff'}, {when(b.at)}{b.page ? `, on ${b.page}` : ''}</p></div>
                <Badge status={b.status} />
              </li>))}</Records>)}
        </Panel>
        <Panel title="Errors in the browser">
          {l.errors.length === 0 ? <p className="text-sm text-mid">No errors caught.</p> : (
            <Table head={['When', 'Page', 'Error', 'Times']}>{l.errors.map((e, i) => <tr key={i}><td className={td}>{when(e.at)}</td><td className={td}>{e.path ?? ''}</td><td className={td}>{e.message}</td><td className={td}>{e.count}</td></tr>)}</Table>)}
        </Panel>
        <Panel title="Email outbox">
          {l.emails.length === 0 ? <p className="text-sm text-mid">No email yet.</p> : (
            <Table head={['When', 'Email', 'Status', 'Sent by', 'Tries']}>{l.emails.map((e, i) => <tr key={i}><td className={td}>{when(e.at)}</td><td className={td}>{e.code && isEmailCode(e.code) ? CATALOGUE[e.code].trigger : e.code ?? ''}</td><td className={td}>{e.status}{e.error ? `: ${e.error}` : ''}</td><td className={td}>{e.provider ?? ''}</td><td className={td}>{e.attempts}</td></tr>)}</Table>)}
        </Panel>
      </div>
    </>
  )
}
