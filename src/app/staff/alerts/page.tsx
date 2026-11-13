import Link from 'next/link'
import { Act } from '@/features/staff/Act'
import { Live } from '@/features/staff/Live'
import { Empty, Title, when } from '@/features/staff/ui'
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
      {rows.length === 0 ? <Empty>No alerts yet.</Empty> : (
        <ul className="space-y-2">
          {rows.map((a) => (
            <li key={a.id} className={`rounded-xl border p-4 ${a.read_at ? 'border-border bg-white' : 'border-brand bg-brand-light'}`}>
              <Link href={a.url} className="font-semibold text-black underline underline-offset-2">{a.title}</Link>
              <p className="text-xs text-mid">{[a.body, when(a.created_at), a.tier === 'urgent' ? 'urgent' : null].filter(Boolean).join(', ')}</p>
            </li>
          ))}
        </ul>)}
    </>
  )
}
