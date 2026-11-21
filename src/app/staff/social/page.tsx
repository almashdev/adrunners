import { Act, sinput } from '@/features/staff/Act'
import { Live } from '@/features/staff/Live'
import { Badge, day, Empty, Panel, Title } from '@/features/staff/ui'
import { door, requireStaff } from '@/server/staff'

interface Post { id: string; channel: string; day: string; pillar: string; caption: string; status: string; note: string | null; by: string | null }
interface View { month: string; months: string[]; rows: Post[] }
const CH: Record<string, string> = { instagram: 'Instagram', tiktok: 'TikTok', facebook: 'Facebook', linkedin: 'LinkedIn' }

// The monthly content plan per channel. Nothing is marked posted until a person has approved it; the database refuses it.
export default async function Social({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  const staff = await requireStaff('/staff/social')
  const q = await searchParams
  const v = await door<View>(staff, 'staff_read', 'social', q.month && /^\d{4}-\d{2}-01$/.test(q.month) ? { month: q.month } : {})
  const next = new Date(); next.setUTCMonth(next.getUTCMonth() + 1); next.setUTCDate(1)
  const waiting = v.rows.filter((r) => r.status === 'draft').length
  return (
    <>
      <Live topics={['alerts']} />
      <Title sub="A plan is written on the 20th for the next month, per channel. Approve each post (edit the words first if you like), post it yourself, then mark it posted. Nothing is marked posted unapproved.">Content calendar</Title>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        {v.months.map((m) => <a key={m} href={`/staff/social?month=${m}`} className={`rounded-lg border px-3 py-1.5 text-sm font-semibold ${m === v.month ? 'border-brand bg-brand-light text-brand-dark' : 'border-border bg-white text-black'}`}>{new Date(`${m}T12:00:00Z`).toLocaleDateString('en-CA', { month: 'long', year: 'numeric', timeZone: 'UTC' })}</a>)}
        <Act action="social_act" hidden={{ what: 'plan', month: `${next.getUTCFullYear()}-${String(next.getUTCMonth() + 1).padStart(2, '0')}-01` }} label="Write next month's plan" quiet />
      </div>
      {v.rows.length === 0 ? <Empty>No plan for this month yet. Press the button to write one.</Empty> : (
        <Panel title={`${waiting} waiting for approval`}>
          <ul className="divide-y divide-border" data-testid="social-posts">
            {v.rows.map((p) => (
              <li key={p.id} className="grid gap-2 py-3 md:grid-cols-[9rem_1fr_16rem]">
                <div className="text-sm"><p className="font-semibold text-black">{day(p.day)}</p><p className="text-mid">{CH[p.channel]} &middot; {p.pillar}</p><Badge status={p.status} /></div>
                <div>
                  {p.status === 'draft' || p.status === 'rejected' ? (
                    <Act action="social_act" hidden={{ what: 'approve', id: p.id }} label="Approve" className="space-y-2"><textarea name="caption" defaultValue={p.caption} rows={3} maxLength={2200} aria-label="Caption" className={sinput} /></Act>
                  ) : <p className="whitespace-pre-wrap text-sm text-black">{p.caption}</p>}
                  {p.note && <p className="mt-1 text-xs text-red-700">Rejected: {p.note}</p>}
                  {p.by && <p className="mt-1 text-xs text-mid">By {p.by}</p>}
                </div>
                <div className="space-y-2">
                  {p.status === 'approved' && <Act action="social_act" hidden={{ what: 'posted', id: p.id }} label="Mark as posted" />}
                  {(p.status === 'draft' || p.status === 'approved') && <Act action="social_act" hidden={{ what: 'reject', id: p.id }} label="Reject" quiet className="space-y-2"><input name="note" placeholder="Why" aria-label="Why" maxLength={300} className={sinput} /></Act>}
                </div>
              </li>))}
          </ul>
        </Panel>)}
    </>
  )
}
