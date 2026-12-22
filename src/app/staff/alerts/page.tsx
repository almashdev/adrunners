import { Act } from '@/features/staff/Act'
import { Live } from '@/features/staff/Live'
import { Title } from '@/features/staff/ui'
import { AlertList } from '@almash/kit/alerts/list'
import '@almash/kit/alerts/alert-list.css'
import { door, requireStaff } from '@/server/staff'

interface Alert { id: string; title: string; body: string | null; url: string; tier: string; created_at: string; read_at: string | null }

export default async function Alerts() {
  const staff = await requireStaff('/staff/alerts')
  const rows = await door<Alert[]>(staff, 'staff_read', 'alerts')
  return (
    <>
      <Live topics={['alerts']} />
      <Title sub="Newest first.">Alerts</Title>
      {rows.some((a) => !a.read_at) && <Act action="alert_read" label="Mark all as read" quiet className="mb-4" />}
      <AlertList items={rows} empty="No alerts yet." />
    </>
  )
}
