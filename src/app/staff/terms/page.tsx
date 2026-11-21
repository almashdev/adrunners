import { PublishTermsForm } from '@/features/choices/StaffForms'
import { Empty, Panel, Table, td, Title, when } from '@/features/staff/ui'
import { door, requireStaff } from '@/server/staff'

interface Row { audience: string; version: number; summary: string; published_at: string; accepted: number }

export default async function Terms() {
  const staff = await requireStaff('/staff/terms')
  const rows = await door<Row[]>(staff, 'admin_read', 'terms')
  return (
    <>
      <Title sub="The one-click pop-up for advertisers and staff. Each agreement is logged with the version and the time.">Updated terms</Title>
      <div className="space-y-5">
        <Panel title="Publish new terms"><PublishTermsForm /></Panel>
        {rows.length === 0 ? <Empty>No versions yet.</Empty> : (
          <Table head={['For', 'Version', 'What changed', 'Published', 'Agreed']}>
            {rows.map((r) => <tr key={`${r.audience}${r.version}`}><td className={td}>{r.audience === 'staff' ? 'Staff' : 'Advertisers'}</td><td className={td}>{r.version}</td><td className={td}>{r.summary}</td><td className={td}>{when(r.published_at)}</td><td className={td}>{r.accepted}</td></tr>)}
          </Table>)}
      </div>
    </>
  )
}
