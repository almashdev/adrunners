import Link from 'next/link'
import { ExportLink } from '@/features/staff/ExportLink'
import { Empty, Table, td, Title, when } from '@/features/staff/ui'
import { door, requireStaff } from '@/server/staff'

interface Row { id: string; business_name: string | null; contact_name: string | null; email: string | null; phone: string | null; created_at: string; has_account: boolean; blocked: boolean; bookings: number }

export default async function Advertisers({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const staff = await requireStaff('/staff/advertisers')
  const q = ((await searchParams).q ?? '').slice(0, 80)
  const rows = await door<Row[]>(staff, 'staff_read', 'advertisers', { q })
  return (
    <>
      <Title sub="See an account the way they see it, or merge a duplicate (Admin).">Advertisers</Title>
      <form method="get" className="mb-4 flex gap-2"><input name="q" defaultValue={q} placeholder="Business, name or email" aria-label="Search advertisers" className="min-h-[40px] w-full max-w-sm rounded-lg border border-mid/50 bg-white px-3 text-base" /><button className="inline-flex min-h-[40px] items-center rounded-lg bg-brand-dark px-4 text-sm font-semibold text-white">Search</button></form>
      {rows.length > 0 && <ExportLink kind="advertisers" role={staff.role} />}
      {rows.length === 0 ? <Empty>No advertisers match. <Link href="/staff/advertisers" className="font-semibold text-brand-dark underline underline-offset-2">Show all</Link>, or try a part of the name.</Empty> : (
        <Table head={['Business', 'Contact', 'Slot requests', 'Account', 'Since']} label="Advertisers" list={{ find: false, filters: ['Account'] }}>
          {rows.map((a) => (
            <tr key={a.id} data-testid="advertiser-row">
              <td className={td}><Link className="font-semibold underline" href={`/staff/advertisers/${a.id}`}>{a.business_name ?? a.contact_name ?? a.email ?? 'Closed account'}</Link></td>
              <td className={td}>{a.contact_name}<span className="block text-xs text-mid">{a.email}</span></td><td className={td}>{a.bookings}</td>
              <td className={td}>{a.blocked ? 'Closed' : a.has_account ? 'Has an account' : 'No account'}</td><td className={td}>{when(a.created_at)}</td>
            </tr>))}
        </Table>)}
    </>
  )
}
