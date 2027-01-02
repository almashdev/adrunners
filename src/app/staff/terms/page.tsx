import { PublishTermsForm } from '@/features/choices/StaffForms'
import { ProgramTerms, type ProgramTermsState } from '@/features/staff/ProgramTerms'
import { day, Empty, Panel, Table, td, Title, when } from '@/features/staff/ui'
import { door, requireStaff } from '@/server/staff'

interface Row { audience: string; version: number; summary: string; published_at: string; accepted: number; starts_on: string | null }

export default async function Terms() {
  const staff = await requireStaff('/staff/terms')
  const [rows, program] = await Promise.all([door<Row[]>(staff, 'admin_read', 'terms'), door<ProgramTermsState>(staff, 'admin_read', 'program_terms')])
  return (
    <>
      <Title sub="The pop-up for advertisers and staff. Each agreement is logged.">Updated terms</Title>
      <div className="space-y-5">
        <Panel title="Publish new terms"><PublishTermsForm /></Panel>
        {rows.length === 0 ? <Empty>No versions yet.</Empty> : (
          <Table head={['For', 'Version', 'What changed', 'Published', 'Agreed']}>
            {rows.map((r) => <tr key={`${r.audience}${r.version}`}><td className={td}>{r.audience === 'staff' ? 'Staff' : r.audience === 'distributor' ? 'Distributors' : 'Advertisers'}</td><td className={td}>{r.version}</td><td className={td}>{r.summary}</td><td className={td}>{when(r.published_at)}{r.starts_on ? `. Starts ${day(r.starts_on)}` : ''}</td><td className={td}>{r.audience === 'distributor' ? 'By email' : r.accepted}</td></tr>)}
          </Table>)}
        <ProgramTerms d={program} />
      </div>
    </>
  )
}
