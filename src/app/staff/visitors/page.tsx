import '@almash/kit/lens/lens.css'
import { LensPanel } from '@almash/kit/lens'
import { Live } from '@/features/staff/Live'
import { Empty, Panel, Table, td, Title, when } from '@/features/staff/ui'
import { door, requireStaff } from '@/server/staff'

interface Visitor { visitor: string; last_at: string; pages: number; last_path: string; kinds: string[]; referrer: string | null }
const HOT = new Set(['calculator', 'estimate_open', 'form_start', 'run_pick', 'form_sent'])

export default async function Visitors() {
  const staff = await requireStaff('/staff/visitors')
  const rows = await door<Visitor[]>(staff, 'staff_read', 'visitors')
  return (
    <>
      <Live topics={['visitors']} />
      <Title sub="The last 24 hours, from the site's own beacon. No cookies and no addresses: a visitor is a code that changes every day.">Visitors</Title>
      {rows.length === 0 ? <Empty>No visits in the last 24 hours.</Empty> : (
        <Table head={['Visitor', 'Last seen', 'Pages', 'Last page', 'Signals', 'Came from']}>
          {rows.map((v) => (
            <tr key={v.visitor}><td className={td}>{v.visitor}</td><td className={td}>{when(v.last_at)}</td><td className={td}>{v.pages}</td><td className={td}>{v.last_path}</td>
              <td className={td}>{v.kinds.filter((k) => HOT.has(k)).map((k) => k.replace('_', ' ')).join(', ')}</td><td className={td}>{v.referrer ? v.referrer.replace(/^https?:\/\//, '').split('/')[0] : 'Direct'}</td></tr>
          ))}
        </Table>)}
      {staff.role === 'admin' || staff.role === 'sales' ? <div className="mt-6"><Panel title="Lens"><LensPanel admin={staff.role === 'admin'} /></Panel></div> : null}
    </>
  )
}
