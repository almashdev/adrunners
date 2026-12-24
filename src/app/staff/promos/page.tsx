import { Act } from '@/features/staff/Act'
import { sinput } from '@/features/staff/styles'
import { Live } from '@/features/staff/Live'
import { Panel, Title, when } from '@/features/staff/ui'
import { dollarsCents } from '@/lib/money'
import { door, requireStaff } from '@/server/staff'

interface Promo { id: string; code: string; label: string; percent_bp: number | null; amount_cents: number | null; ends_at: string | null; max_uses: number | null; uses: number; first_run_only: boolean
  active: boolean; source: string; for: string | null; created_at: string }
const lbl = 'text-xs font-semibold uppercase tracking-wide text-mid'

// Promo codes: every staff role reads the list (to answer advertisers); Admins make codes and switch them off.
// Codes won in the discount game are listed too, each for one person.
export default async function Promos() {
  const staff = await requireStaff('/staff/promos')
  const rows = await door<Promo[]>(staff, 'staff_read', 'promos')
  const admin = staff.role === 'admin'
  return (
    <>
      <Live topics={['settings']} />
      <Title sub="Codes advertisers add to a request or to a quote before paying. Discounts apply to the slot price, never to HST, and stop at the cap in Settings.">Promo codes</Title>
      <div className="grid items-start gap-5 [&>*]:min-w-0 lg:grid-cols-[minmax(0,1fr)_360px]">
        <Panel title="Codes">
          {rows.length === 0 ? <p className="text-sm text-mid">No codes yet.</p> : (
            <ul className="divide-y divide-border text-sm" data-testid="promos">{rows.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center justify-between gap-3 py-2">
                <div><p className="font-semibold text-black">{c.code} <span className="font-normal text-mid">{c.label}</span></p>
                  <p className="text-xs text-mid">{c.percent_bp ? `${c.percent_bp / 100} percent off` : `${dollarsCents(c.amount_cents)} off`}{c.first_run_only ? ', first run only' : ''}, used {c.uses}{c.max_uses ? ` of ${c.max_uses}` : ''}{c.ends_at ? `, ends ${when(c.ends_at)}` : ''}{c.source === 'game' ? `, won in the game${c.for ? ` by ${c.for}` : ''}` : ''}{c.active ? '' : ', switched off'}</p></div>
                {admin && c.active && <Act action="promo_save" hidden={{ id: c.id, active: 'false' }} label="Switch off" quiet />}
              </li>))}</ul>)}
        </Panel>
        {admin && (
          <Panel title="New code">
            <Act action="promo_save" label="Make the code" className="space-y-3">
              <div><label className={lbl} htmlFor="p_code">Code</label><input id="p_code" name="code" required maxLength={24} className={`${sinput} uppercase`} placeholder="SPRING10" /></div>
              <div><label className={lbl} htmlFor="p_label">What it gives</label><input id="p_label" name="label" required maxLength={120} className={sinput} placeholder="10 percent off a spring run" /></div>
              <div className="grid grid-cols-2 gap-2">
                <div><label className={lbl} htmlFor="p_pct">Percent off</label><input id="p_pct" name="percent" inputMode="decimal" className={sinput} /></div>
                <div><label className={lbl} htmlFor="p_amt">Or dollars off</label><input id="p_amt" name="amount" inputMode="decimal" className={sinput} /></div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div><label className={lbl} htmlFor="p_ends">Last day</label><input id="p_ends" name="ends" type="date" className={sinput} /></div>
                <div><label className={lbl} htmlFor="p_max">Most uses</label><input id="p_max" name="max_uses" inputMode="numeric" className={sinput} /></div>
              </div>
              <label className="flex items-center gap-2 text-sm text-black"><input type="checkbox" role="switch" name="first_run_only" value="true" className="switch" /> First run only</label>
            </Act>
          </Panel>)}
      </div>
    </>
  )
}
