import Link from 'next/link'
import { Live } from '@/features/staff/Live'
import { sbtn2 } from '@/features/staff/styles'
import { Empty, Panel, Table, td, Title } from '@/features/staff/ui'
import { BatchAnswer } from '@/features/unanswered/BatchAnswer'
import { sortUnanswered, waitWords, type BatchRow } from '@/features/unanswered/model'
import { NotForRole } from '@/features/staff/NotForRole'
import { door, requireStaff } from '@/server/staff'
import { sbtn2 } from '@/features/staff/styles'

interface Row { kind: 'lead' | 'text' | 'missed_call' | 'chat'; id: string; name: string; preview: string | null; waiting_since: string; minutes: number; late: boolean; url: string }
const WHAT: Record<Row['kind'], string> = { lead: 'Lead', text: 'Text', missed_call: 'Missed call', chat: 'Live chat' }
export const dynamic = 'force-dynamic'

// Every lead with no contact yet, every text with no reply and every missed call not called back, longest wait first.
export default async function Unanswered() {
  const staff = await requireStaff('/staff/unanswered')
  if (staff.role === 'finance') return <NotForRole title="Unanswered" who="Sales and Operations" />
  const [d, batch] = await Promise.all([door<{ rows: Row[]; late_after_minutes: number }>(staff, 'staff_read', 'unanswered'), door<BatchRow[]>(staff, 'staff_read', 'answer_batch')])
  const rows = sortUnanswered(d.rows)
  const late = rows.filter((r) => r.late).length
  return (
    <>
      <Live topics={['leads', 'texts', 'calls', 'messages']} />
      <Title sub={`A text or call is late after ${d.late_after_minutes} minutes. Chats and missed calls come first.`}>Unanswered</Title>
      {batch.some((r) => !r.skip) && <div className="mb-5"><Panel title="Answer several at once"><details><summary className="min-h-[44px] cursor-pointer py-2.5 text-sm font-semibold text-brand-dark">Write one answer</summary><BatchAnswer rows={batch} /></details></Panel></div>}
      <Panel title={`${rows.length} waiting${late ? `, ${late} late` : ''}`}>
        {rows.length === 0 ? <Empty>Everyone has an answer. Next, call the hottest <Link href="/staff/leads" className="font-semibold text-brand-dark underline underline-offset-2">lead</Link>.</Empty> : (
          <Table head={['Who', 'What', 'Said', 'Waiting', '']} label="Unanswered" list={{ filters: ['What'] }}>
            {rows.map((r) => (
              <tr key={`${r.kind}-${r.id}`} data-testid="unanswered-row" className="border-t border-border">
                <td className={td}>{r.name}</td><td className={td}>{WHAT[r.kind]}</td><td className={td}>{r.preview ?? ''}</td>
                <td className={`${td} ${r.late ? 'font-semibold text-red-700' : ''}`}>{waitWords(r.minutes)}</td>
                <td className={td}><Link className={sbtn2} href={r.url}>{r.kind === 'lead' ? 'Open' : r.kind === 'text' || r.kind === 'chat' ? 'Reply' : 'Call back'}</Link></td>
              </tr>))}
          </Table>)}
      </Panel>
    </>
  )
}
