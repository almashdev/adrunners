import Link from 'next/link'
import { stop } from '@almash/kit/time'
import { Act } from '@/features/staff/Act'
import { Live } from '@/features/staff/Live'
import { NotForRole } from '@/features/staff/NotForRole'
import { messageLine, nextStates, PROSPECT_KIND, PROSPECT_STATUS, sendingLine, type Outreach, type Prospect } from '@/features/staff/outreach'
import { sinput, spick } from '@/features/staff/styles'
import { Badge, Empty, Panel, Records, Title, when } from '@/features/staff/ui'
import { ToRow } from '@/features/staff/ToRow'
import { door, requireStaff } from '@/server/staff'

export const dynamic = 'force-dynamic'
const lbl = 'text-xs font-semibold uppercase tracking-wide text-mid'
const TONE: Record<string, string> = { to_contact: 'new', contacted: 'contacted', replied: 'new', joined: 'approved', not_interested: 'lost', do_not_contact: 'void' }
const TABS: Array<[string, string, (p: Prospect) => boolean]> = [['open', 'To do', (p) => p.status === 'to_contact' || p.status === 'replied'], ['contacted', 'Contacted', (p) => p.status === 'contacted'],
  ['joined', 'Joined', (p) => p.status === 'joined'], ['closed', 'Closed', (p) => p.status === 'not_interested' || p.status === 'do_not_contact']]

// Outreach (0207): people, delivery companies and business partners we may write to. Operations keep the list; an Admin
// approves the exact words and switches sending on. The database decides who gets what, how many a day, and who never does.
export default async function OutreachPage({ searchParams }: { searchParams: Promise<{ tab?: string; id?: string }> }) {
  const staff = await requireStaff('/staff/outreach')
  if (staff.role !== 'admin' && staff.role !== 'ops') return <NotForRole title="Outreach" who="Operations" />
  const [q, d] = await Promise.all([searchParams, door<Outreach>(staff, 'ops_read', 'outreach')])
  const admin = staff.role === 'admin', asked = d.rows.find((r) => r.id === q.id)
  const tab = (asked ? TABS.find((t) => t[2](asked)) : TABS.find((t) => t[0] === q.tab)) ?? TABS[0]!, rows = d.rows.filter(tab[2])
  const waiting = Object.keys(PROSPECT_KIND).map((k) => [k, d.rows.filter((r) => r.kind === k && r.status === 'to_contact' && r.email && !r.approved_at).length] as const).filter(([, n]) => n > 0)
  return (
    <>
      <Live topics={['outreach']} />
      <ToRow />
      <Title sub="People who could deliver for us, and businesses that could send others.">Outreach</Title>
      <div className="grid items-start gap-5 [&>*]:min-w-0 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="space-y-4">
          <nav aria-label="Outreach lists" className="flex flex-wrap gap-2">{TABS.map(([k, w, f]) => <Link key={k} href={`/staff/outreach?tab=${k}`} aria-current={k === tab[0] ? 'page' : undefined} className={spick(k === tab[0])}>{w} ({d.rows.filter(f).length})</Link>)}</nav>
          {rows.length === 0 ? <Empty>{d.rows.length === 0 ? 'Nobody yet. Add the first ones here.' : 'Nobody here.'}</Empty> : (
            <Records id="outreach" className="space-y-3" testId="outreach-rows">{rows.map((r) => <Row key={r.id} r={r} d={d} admin={admin} open={r.id === q.id} />)}</Records>)}
        </div>
        <div className="space-y-5">
          <Panel title="Sending">
            <p className="text-sm text-black" data-testid="outreach-sending">{sendingLine(d)}</p>
            <p className="mt-2 text-sm text-mid">Each person gets one message and one short reminder at most. Every email has a link to stop, and our stop lists count.</p>
            {admin && <Act key={String(d.on)} action="setting_set" hidden={{ key: 'recruit_mail_on', _kind: 'boolean', value: String(!d.on) }} label={d.on ? 'Switch sending off' : 'Switch sending on'} quiet className="mt-3" />}
            {admin && waiting.map(([k, n]) => <Act key={k} action="outreach_act" hidden={{ what: 'approve_all', kind: k }} label={`Approve ${n} with our words: ${PROSPECT_KIND[k]!.toLowerCase()}`} quiet className="mt-3" />)}
          </Panel>
          <Panel title="Add to the list">
            <Act action="outreach_add" label="Add to the list" className="space-y-3">
              <div><label className={lbl} htmlFor="o_kind">Who they are</label><select id="o_kind" name="kind" defaultValue="person" className={sinput}>{Object.entries(PROSPECT_KIND).map(([k, w]) => <option key={k} value={k}>{w}</option>)}</select></div>
              <div><label className={lbl} htmlFor="o_list">One on each line, or paste a list</label><textarea id="o_list" name="list" rows={5} required maxLength={20000} placeholder={'Name, email, phone, area\nDelivery Co, hello@example.test, 905 555 0100, Oakville'} className={`${sinput} py-2`} /><p className="mt-1 text-xs text-mid">A name with an email address or a phone number. Commas or tabs between them.</p></div>
              <div><label className={lbl} htmlFor="o_source">Where the address is published</label><input id="o_source" name="source" required minLength={5} maxLength={300} placeholder="The contact page of their website" className={sinput} /></div>
              <label className="flex items-start gap-2 text-sm text-black"><input type="checkbox" name="published" value="true" required className="mt-1 size-4" /><span>They publish it for business contact, with no note that says no offers, and we write about their work.</span></label>
              <div><label className={lbl} htmlFor="o_note">Note (optional)</label><input id="o_note" name="note" maxLength={1000} className={sinput} /></div>
            </Act>
          </Panel>
        </div>
      </div>
    </>
  )
}

function Row({ r, d, admin, open }: { r: Prospect; d: Outreach; admin: boolean; open: boolean }) {
  const line = messageLine(r, d, when), first = r.status === 'to_contact' && !r.sent_at, mail = first && !!r.email && !r.stopped
  return (
    <li id={`p-${r.id}`} className={`scroll-mt-24 space-y-2 rounded-xl border bg-white p-4 text-sm ${open ? 'border-brand-dark' : 'border-border'}`}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1"><b className="text-base text-black">{r.name}</b><Badge status={TONE[r.status] ?? r.status} word={PROSPECT_STATUS[r.status]} /><span className="text-mid">{PROSPECT_KIND[r.kind]}{r.area ? `, ${r.area}` : ''}</span></div>
      <p className="break-words text-black">{[r.email, r.phone].filter(Boolean).join(', ')}</p>
      <p className="break-words text-mid">Address from: {stop(r.source)} Added {stop(`${when(r.created_at)}${r.added_by ? ` by ${r.added_by}` : ''}`)}{r.note ? ` ${r.note}` : ''}</p>
      {line && <p className="text-black">{line}</p>}
      {r.status === 'replied' && <p className="text-black">They answered {stop(when(r.replied_at))} <Link href={r.lead_id ? `/staff/inbox?c=lead:${r.lead_id}` : '/staff/inbox'} className="inline-flex min-h-11 items-center font-semibold text-brand-dark underline underline-offset-2">Open the inbox</Link></p>}
      {(mail || r.sent_at) && (
        <details className="rounded-lg bg-cream p-3" open={open && mail}><summary className="min-h-6 cursor-pointer font-semibold text-black">{r.sent_at ? 'What we wrote' : r.approved_at ? 'The approved message' : 'The message'}</summary>
          {mail && admin ? (
            <Act action="outreach_act" hidden={{ id: r.id, what: 'approve' }} label={r.approved_at ? 'Save and approve again' : 'Approve this message'} className="mt-2 space-y-2">
              <div><label className={lbl} htmlFor={`s-${r.id}`}>Subject</label><input id={`s-${r.id}`} name="subject" required maxLength={150} defaultValue={r.message.subject} className={sinput} /></div>
              <div><label className={lbl} htmlFor={`b-${r.id}`}>Message</label><textarea id={`b-${r.id}`} name="body" required rows={12} maxLength={3000} defaultValue={r.message.body} className={`${sinput} py-2`} /></div>
              <p className="text-xs text-mid">A button, our address and the link to stop are added under it.</p>
            </Act>) : <div className="mt-2 whitespace-pre-wrap text-black"><b>{r.message.subject}</b>{`\n\n${r.message.body}`}</div>}
          {mail && admin && r.approved_at && <Act action="outreach_act" hidden={{ id: r.id, what: 'hold' }} label="Take the approval back" quiet className="mt-2" />}
        </details>)}
      <div className="flex flex-wrap items-start gap-2">
        {nextStates(r).map((s) => <Act key={s} action="outreach_act" hidden={{ id: r.id, what: s }} label={s === 'contacted' ? 'I called them' : PROSPECT_STATUS[s]!} quiet />)}
        {first && <Act action="outreach_act" hidden={{ id: r.id, what: 'remove' }} label="Take off the list" quiet />}
      </div>
    </li>
  )
}
