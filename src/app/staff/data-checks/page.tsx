import Link from 'next/link'
import { Live } from '@/features/staff/Live'
import { RemindForm } from '@/features/choices/StaffForms'
import { Empty, Panel, Title } from '@/features/staff/ui'
import { door, requireStaff } from '@/server/staff'

interface Row { id: string; name: string; email: string | null; checks: Array<{ code: string; level: string; title: string; text: string }> }

// Advertisers with a detail to fix (a missing name or phone, a postal code outside the regions we serve, a name that does not
// match what they signed). A blocking one stops the run going on; a reminder email names what to fix, once a day at most.
export default async function DataChecks() {
  const staff = await requireStaff('/staff/data-checks')
  const { advertisers } = await door<{ advertisers: Row[] }>(staff, 'staff_read', 'data_checks')
  return (
    <>
      <Live topics={['bookings']} />
      <Title sub="Advertisers see these as a pop-up in their account and fix them there. Blocking ones are shown first.">Details to fix</Title>
      {advertisers.length === 0 ? <Empty>Nothing to fix. Every advertiser has the details we need.</Empty> : (
        <div className="space-y-3" data-testid="data-checks-list">
          {[...advertisers].sort((a, b) => Number(b.checks.some((c) => c.level === 'blocking')) - Number(a.checks.some((c) => c.level === 'blocking'))).map((a) => (
            <Panel key={a.id} title={a.name}>
              <ul className="mb-3 space-y-1 text-sm">{a.checks.map((c) => <li key={c.code}><strong className={c.level === 'blocking' ? 'text-red-700' : 'text-black'}>{c.title}</strong>{c.level === 'blocking' ? ' (blocking)' : ''}: <span className="text-mid">{c.text}</span></li>)}</ul>
              <div className="flex flex-wrap items-center gap-4"><Link href={`/staff/advertisers/${a.id}`} className="text-sm font-semibold text-brand-dark underline underline-offset-2">View as the advertiser</Link>{a.email && <RemindForm id={a.id} />}</div>
            </Panel>))}
        </div>)}
    </>
  )
}
