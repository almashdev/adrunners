import '@almash/kit/lens/lens.css'
import '@almash/kit/live-map/live-map.css'
import { LensPanel } from '@almash/kit/lens'
import { SOUTHERN_ONTARIO } from '@almash/kit/live-map'
import { LiveMap } from '@almash/kit/live-map/LiveMap'
import { Live } from '@/features/staff/Live'
import { Empty, Panel, Table, td, Title, when } from '@/features/staff/ui'
import { redirect } from 'next/navigation'
import { roleBlocked } from '@/features/staff/nav'
import { liveMap } from '@/server/live-map'
import { door, requireStaff } from '@/server/staff'

interface Visitor { visitor: string; last_at: string; pages: number; last_path: string; kinds: string[]; referrer: string | null }
const HOT = new Set(['calculator', 'estimate_open', 'form_start', 'run_pick', 'form_sent'])

// Sales and Admin (nav.ts sends other roles to the overview, and app.door and app.live_map check it): the shared map, then the
// signals of each visitor, which the map does not say.
export default async function Visitors() {
  const staff = await requireStaff('/staff/visitors')
  if (roleBlocked(staff.role, '/staff/visitors')) redirect('/staff')
  const [first, rows] = await Promise.all([liveMap.read({ id: staff.id, aal: staff.session.aal, role: staff.role }).catch(() => null), door<Visitor[]>(staff, 'staff_read', 'visitors')])
  return (
    <>
      <Live topics={['visitors']} />
      <Title>Visitors</Title>
      <LiveMap endpoint="/api/staff/live-map" initial={first} home={SOUTHERN_ONTARIO} words={{ title: 'Live map', area: 'Ontario', order: 'Slot request', leads: 'Leads and slot requests' }} />
      <h2 className="mb-1 mt-8 font-display text-xl font-extrabold text-black">The last 24 hours</h2>
      <p className="mb-3 text-sm text-mid">What each visitor did. No cookies and no addresses: a visitor is a code that changes every day.</p>
      {rows.length === 0 ? <Empty>No visits in the last 24 hours.</Empty> : (
        <Table head={['Visitor', 'Last seen', 'Pages', 'Last page', 'Signals', 'Came from']} label="Visitors" list={{ filters: ['Came from'], cap: 100 }}>
          {rows.map((v) => (
            <tr key={v.visitor}><td className={td}>{v.visitor}</td><td className={td}>{when(v.last_at)}</td><td className={td}>{v.pages}</td><td className={td}>{v.last_path}</td>
              <td className={td}>{v.kinds.filter((k) => HOT.has(k)).map((k) => k.replace('_', ' ')).join(', ')}</td><td className={td}>{v.referrer ? v.referrer.replace(/^https?:\/\//, '').split('/')[0] : 'Direct'}</td></tr>
          ))}
        </Table>)}
      <div className="mt-6"><Panel title="Lens"><LensPanel admin={staff.role === 'admin'} /></Panel></div>
    </>
  )
}
