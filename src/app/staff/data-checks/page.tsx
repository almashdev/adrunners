import Link from 'next/link'
import { readIssues, type DataIssue } from '@almash/kit/data-checks'
import { Live } from '@/features/staff/Live'
import { RemindForm } from '@/features/choices/StaffForms'
import { AnswerForms } from '@/features/staff/DataChecks'
import { sbtn2 } from '@/features/staff/styles'
import { Empty, Panel, Records, Title, when } from '@/features/staff/ui'
import { door, requireStaff } from '@/server/staff'
import { sbtn2 } from '@/features/staff/styles'

interface Row { id: string; name: string; email: string | null; issues: unknown; reminded_at: string | null }

function Issue({ issue, subjectId }: { issue: DataIssue; subjectId: string }) {
  return (
    <li className="space-y-2">
      <p className="text-sm"><strong className={issue.severity === 'blocking' ? 'text-red-700' : 'text-black'}>{issue.label}</strong>{issue.severity === 'blocking' ? ' (must fix)' : ''}: <span className="text-mid">{issue.message} {issue.fix}</span></p>
      {issue.severity === 'blocking' ? null : <AnswerForms issue={issue} subjectId={subjectId} />}
    </li>
  )
}

const blockingFirst = (rows: Row[]) => [...rows].sort((a, b) => Number(readIssues(b.issues).some((i) => i.severity === 'blocking')) - Number(readIssues(a.issues).some((i) => i.severity === 'blocking')))

// Every open data check (REQ-029): advertisers (a missing name or phone, a postal code outside the regions we serve, a name that
// does not match what they signed) and distributors (no way to pay them, a bank account in another name, no phone). A blocking
// one stops the work; a warning can be put off or marked correct with the reason. A reminder email names what to fix, once a day.
export default async function DataChecks() {
  const staff = await requireStaff('/staff/data-checks')
  const { advertisers, distributors = [] } = await door<{ advertisers: Row[]; distributors?: Row[] }>(staff, 'staff_read', 'data_checks')
  const people = (rows: Row[], href: ((id: string) => string) | null, subject: 'advertiser' | 'distributor') => blockingFirst(rows).map((a) => (
    <li key={a.id}>{Panel({ title: a.name, children: <>
      <ul className="mb-3 space-y-3">{readIssues(a.issues).map((i) => <Issue key={i.key} issue={i} subjectId={a.id} />)}</ul>
      <div className="flex flex-wrap items-center gap-4">{href && <Link href={href(a.id)} className={sbtn2}>Open the record</Link>}
        {a.email && <RemindForm id={a.id} subject={subject} />}{a.reminded_at && <span className="text-sm text-mid">Last reminder {when(a.reminded_at)}</span>}</div></> })}</li>))
  return (
    <>
      <Live topics={['bookings']} />
      <Title sub="Advertisers fix these in their account, distributors by a reply. Blocking ones first.">Details to fix</Title>
      <h2 className="mb-2 mt-4 text-lg font-bold text-black">Advertisers ({advertisers.length})</h2>
      {advertisers.length === 0 ? <Empty>Every advertiser has the details we need.</Empty> : <Records id="advertisers-to-fix" className="space-y-3" testId="data-checks-list">{people(advertisers, (id) => `/staff/advertisers/${id}`, 'advertiser')}</Records>}
      <h2 className="mb-2 mt-6 text-lg font-bold text-black">Distributors ({distributors.length})</h2>
      {distributors.length === 0 ? <Empty>Every distributor can be reached and paid.</Empty> : <Records id="distributors-to-fix" className="space-y-3" testId="data-checks-distributors">{people(distributors, staff.role === 'sales' ? null : (id) => `/staff/distributors/${id}`, 'distributor')}</Records>}
    </>
  )
}
