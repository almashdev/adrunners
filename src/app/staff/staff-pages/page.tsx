import { Act } from '@/features/staff/Act'
import { Live } from '@/features/staff/Live'
import { sinput } from '@/features/staff/styles'
import { Badge, day, Empty, Panel, Table, td, Title } from '@/features/staff/ui'
import type { StaffPageRow, StaffPagesData } from '@/features/staff-pages/model'
import { dollarsCents } from '@/lib/money'
import { door, requireStaff } from '@/server/staff'

export const dynamic = 'force-dynamic'
const lbl = 'text-xs font-semibold uppercase tracking-wide text-mid'
const fold = 'group'
const sum = 'inline-flex min-h-[44px] cursor-pointer items-center text-sm font-semibold text-brand-dark underline underline-offset-2'

const State = ({ r }: { r: StaffPageRow }) => r.taken_down ? <><Badge status="taken_down" /><span className="mt-1 block text-xs text-mid">{r.reason}</span></>
  : r.live ? <Badge status="active" /> : <><Badge status="draft" /><span className="mt-1 block text-xs text-mid">{!r.handle ? 'No page yet' : !r.sales || !r.active ? 'Hidden: not in Sales now' : 'Not published'}</span></>

// Admin: every sales person's page and plan (REQ-115, 0088). Take a page down, include Pro at no charge, and the settings.
export default async function StaffPages() {
  const staff = await requireStaff('/staff/staff-pages')
  const d = await door<StaffPagesData>(staff, 'admin_read', 'staff_pages')
  const s = d.settings, pro = s.plans.find((p) => p.key === 'pro'), free = s.plans.find((p) => p.key === 'free')
  return (
    <>
      <Live topics={['pages', 'plans']} />
      <Title sub={`${d.rows.filter((r) => r.live).length} live. Plans paid by card: ${dollarsCents(d.mrr_cents)} a month.`}>Staff pages</Title>
      <div className="grid items-start gap-5 [&>*]:min-w-0 xl:grid-cols-[minmax(0,1fr)_340px]">
        <Panel title="People in Sales">
          {d.rows.length === 0 ? <Empty>Nobody has the Sales role yet. Each person in Sales gets a page.</Empty> : (
            <Table head={['Person', 'Page', 'Plan', 'Change']} label="Staff pages" list={{ filters: ['Page'] }}>
              {d.rows.map((r) => (
                <tr key={r.id} data-testid="staff-page-row" className="border-t border-border">
                  <td className={td}><span className="font-semibold">{r.name}</span>
                    {r.handle && <span className="block text-xs text-mid">{r.live ? <a className="inline-flex min-h-[32px] items-center underline underline-offset-2" href={`/p/${r.handle}`}>/p/{r.handle}</a> : `/p/${r.handle}`}{r.domain ? `, ${r.domain} (${r.domain_live ? 'on' : 'off'})` : ''}</span>}</td>
                  <td className={td}>{State({ r })}</td>
                  <td className={td}>{r.plan === 'pro' ? 'Pro' : 'Free'}
                    <span className="block text-xs text-mid">{r.source === 'granted' ? `Included${r.period_end ? ` until ${day(r.period_end)}` : ''}${r.note ? `. ${r.note}` : ''}` : r.source === 'card' ? (r.status === 'past_due' ? 'Payment did not go through' : r.ending ? `Ends ${day(r.period_end)}` : `Renews ${day(r.period_end)}`) : ''}</span></td>
                  <td className={td}>
                    {r.taken_down ? <Act action="page_takedown" hidden={{ id: r.id, on: 'false' }} label="Allow it again" quiet /> : r.handle ? (
                      <details className={fold}><summary className={sum}>Take down</summary>
                        <Act action="page_takedown" hidden={{ id: r.id, on: 'true' }} label="Take the page down" className="mt-2 space-y-2">
                          <label className={lbl} htmlFor={`why-${r.id}`}>Reason (they see it)</label><input id={`why-${r.id}`} name="reason" required minLength={3} maxLength={300} className={sinput} /></Act></details>) : null}
                    {r.source === 'granted' ? <Act action="plan_grant_end" hidden={{ id: r.id }} label="End the included Pro" quiet className="mt-2" /> : r.active && r.sales ? (
                      <details className={fold}><summary className={sum}>Include Pro</summary>
                        <Act action="plan_grant" hidden={{ id: r.id }} label="Include Pro at no charge" className="mt-2 space-y-2">
                          <div><label className={lbl} htmlFor={`until-${r.id}`}>Last day (empty: no end)</label><input id={`until-${r.id}`} name="until" type="date" className={sinput} /></div>
                          <div><label className={lbl} htmlFor={`note-${r.id}`}>Note for Admins</label><input id={`note-${r.id}`} name="note" maxLength={300} className={sinput} /></div>
                          {r.source === 'card' && <p className="text-xs text-mid">Their paid plan stops now and the included one takes its place. A month already paid is not sent back.</p>}
                        </Act></details>) : null}
                  </td>
                </tr>))}
            </Table>)}
        </Panel>
        <Panel title="Settings">
          <Act action="page_settings" label="Save the settings" className="space-y-3">
            <label className="flex min-h-[44px] items-center gap-3 text-sm text-black"><input type="checkbox" name="pages_on" value="true" defaultChecked={s.page.on} className="size-5 accent-[var(--brand-dark)]" />Staff pages are on</label>
            <label className="flex min-h-[44px] items-center gap-3 text-sm text-black"><input type="checkbox" name="plans_on" value="true" defaultChecked={s.on} className="size-5 accent-[var(--brand-dark)]" />Pro is on sale</label>
            <div><label className={lbl} htmlFor="price">Pro, dollars a month, HST in it</label><input id="price" name="price" inputMode="decimal" required defaultValue={((pro?.price_cents ?? 0) / 100).toString()} className={sinput} /></div>
            <div><label className={lbl} htmlFor="items">Areas and runs on a free page</label><input id="items" name="items" inputMode="numeric" required defaultValue={String(free?.limits.items ?? 10)} className={sinput} /></div>
            <div><label className={lbl} htmlFor="ref_days">Days a visit counts for a booking</label><input id="ref_days" name="ref_days" inputMode="numeric" required defaultValue={String(s.page.ref_days)} className={sinput} /></div>
            <details><summary className={sum}>Names nobody may use</summary>
              <div className="mt-2 space-y-3"><div><label className={lbl} htmlFor="reserved">Page addresses, with a comma between</label><textarea id="reserved" name="reserved" rows={3} defaultValue={s.page.reserved.join(', ')} className={`${sinput} py-2`} /></div>
                <div><label className={lbl} htmlFor="blocked_words">Words, with a comma between</label><textarea id="blocked_words" name="blocked_words" rows={2} defaultValue={s.page.blocked_words.join(', ')} className={`${sinput} py-2`} /></div></div></details>
            <p className="text-xs text-mid">A new price is for new plans. A running plan keeps the price it was bought at.</p>
          </Act>
        </Panel>
      </div>
    </>
  )
}
