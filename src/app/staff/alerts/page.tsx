import Link from 'next/link'
import { Act } from '@/features/staff/Act'
import { Live } from '@/features/staff/Live'
import { Title } from '@/features/staff/ui'
import { OpenedSeen } from '@almash/kit/alerts/seen'
import { alertsSeen } from '@/server/actions/alerts-seen'
import { AlertList } from '@almash/kit/alerts/list'
import { groupPerson, type FeedAlert } from '@almash/kit/alerts'
import '@almash/kit/alerts/alert-list.css'
import { door, requireStaff } from '@/server/staff'

export default async function Alerts({ searchParams }: { searchParams: Promise<{ f?: string }> }) {
  const staff = await requireStaff('/staff/alerts')
  const [rows, q] = await Promise.all([door<FeedAlert[]>(staff, 'staff_read', 'alerts'), searchParams])
  const all = q.f === 'all', shown = all ? rows : rows.filter((a) => !a.read_at)
  const tab = (on: boolean, href: string, label: string) => (
    <Link prefetch={false} href={href} aria-current={on ? 'page' : undefined} className={`inline-flex min-h-[44px] items-center rounded-full border px-5 text-sm font-semibold ${on ? 'border-black bg-black text-white' : 'border-border bg-white text-black'}`}>{label}</Link>)
  return (
    <>
      <Live topics={['alerts']} />
      <Title sub="Newest first.">Alerts</Title>
      <nav aria-label="Show" className="mb-4 flex flex-wrap gap-2">{tab(!all, '/staff/alerts', 'Unread')}{tab(all, '/staff/alerts?f=all', 'All')}</nav>
      {rows.some((a) => !a.read_at) && <Act action="alert_read" label="Mark all as read" quiet className="mb-4" />}
      <OpenedSeen seen={alertsSeen} cards={groupPerson(shown).map((g) => g.lines.map((l) => l.id))}>
        <AlertList items={shown} empty={all ? 'No alerts yet.' : 'Nothing unread. You are up to date.'} />
      </OpenedSeen>
    </>
  )
}
