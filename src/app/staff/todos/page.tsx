import Link from 'next/link'
import { Act } from '@/features/staff/Act'
import { sinput } from '@/features/staff/styles'
import { Live } from '@/features/staff/Live'
import { day, Empty, Panel, Records, Title, when } from '@/features/staff/ui'
import { door, requireStaff, ROLE_LABEL, type Role } from '@/server/staff'

interface Todo { id: string; title: string; kind: string; role: string | null; due: string | null; priority: number; url: string | null; created_at: string; done_at: string | null; auto: boolean }

// The list holds only what this person can do (app.todo_seen). An e-Transfer is answered on Reconciliation, and its To do closes by itself.
export default async function Todos() {
  const staff = await requireStaff('/staff/todos')
  const rows = await door<Todo[]>(staff, 'staff_read', 'todos')
  const open = rows.filter((t) => !t.done_at), done = rows.filter((t) => t.done_at)
  return (
    <>
      <Live topics={['todos']} />
      <Title sub="Automatic To-dos close themselves when the work is done.">To do</Title>
      <div className="grid items-start gap-5 [&>*]:min-w-0 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="space-y-5">
          {open.length === 0 ? <Empty>Nothing is waiting. <Link href="/staff" className="font-semibold text-brand-dark underline underline-offset-2">Overview</Link> shows what is next.</Empty> : (
            <Records id="todos" className="space-y-2">
              {open.map((t) => (
                <li key={t.id} data-testid="todo-row" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-white p-4">
                  <div><p className="font-semibold text-black">{t.url ? <Link className="underline underline-offset-2" href={t.url}>{t.title}</Link> : t.title}</p>
                    <p className="text-xs text-mid">{[t.role ? ROLE_LABEL[t.role as Role] ?? t.role : null, t.due ? `due ${day(t.due)}` : null, t.auto ? 'automatic' : 'added by staff', when(t.created_at)].filter(Boolean).join(', ')}</p></div>
                  {t.kind !== 'etransfer_check' && <Act action="todo_close" hidden={{ id: t.id }} label="Done" quiet />}
                </li>
              ))}
            </Records>)}
          {done.length > 0 && <Panel title="Closed in the last two days"><Records id="todos-closed" className="space-y-1 text-sm text-mid">{done.map((t) => <li key={t.id}>{t.title}, closed {when(t.done_at)}</li>)}</Records></Panel>}
        </div>
        <Panel title="Add a To-do">
          <Act action="todo_add" label="Add" className="space-y-3">
            <div><label className="text-xs font-semibold uppercase tracking-wide text-mid" htmlFor="title">What needs doing</label><input id="title" name="title" maxLength={200} className={sinput} /></div>
            <div><label className="text-xs font-semibold uppercase tracking-wide text-mid" htmlFor="due">Due (optional)</label><input id="due" name="due" type="date" className={sinput} /></div>
          </Act>
        </Panel>
      </div>
    </>
  )
}
