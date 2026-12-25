import { GreetingsAdmin, type GreetingList } from '@almash/kit/greetings'
import { Act } from '@/features/staff/Act'
import { sinput } from '@/features/staff/styles'
import { Live } from '@/features/staff/Live'
import { Tabs } from '@/features/staff/Tabs'
import { Panel, Title, when } from '@/features/staff/ui'
import { dollarsCents } from '@/lib/money'
import { saveGreeting } from '@/server/actions/greetings'
import { door, requireStaff } from '@/server/staff'

interface Promo { id: string; code: string; label: string; percent_bp: number | null; max_off_cents: number | null; amount_cents: number | null; ends_at: string | null; max_uses: number | null; uses: number; first_run_only: boolean
  active: boolean; source: string; for: string | null; created_at: string }
const HOLD: Record<string, string> = { address: 'Nothing goes out until our own web address is set.', mail_address: 'Nothing goes out until our mailing address is typed in Settings.' }
const SAID: Record<string, string> = { saved: 'Saved.', day: 'Not saved: a day moves by 7 days at most, and not into the past.', no: 'Not saved. Check each value and try again.' }
const lbl = 'text-xs font-semibold uppercase tracking-wide text-mid'

// Promo codes: every staff role reads the list (to answer advertisers); Admins make codes and switch them off.
// Codes won in the discount game are listed too, each for one person. The holiday greetings and their gift are the second tab.
export default async function Promos({ searchParams }: { searchParams: Promise<{ said?: string }> }) {
  const [staff, { said }] = await Promise.all([requireStaff('/staff/promos'), searchParams])
  const [rows, greetings] = await Promise.all([door<Promo[]>(staff, 'staff_read', 'promos'), door<GreetingList & { hold: string | null }>(staff, 'staff_read', 'greetings')])
  const admin = staff.role === 'admin'
  return (
    <>
      <Live topics={['settings']} />
      <Title sub="Codes advertisers add to a request or to a quote before paying. Discounts apply to the slot price, never to HST, and stop at the cap in Settings.">Promo codes</Title>
      <Tabs label="Promo codes" tabs={[
        { id: 'codes', label: 'Codes', panel: (
          <div className="grid items-start gap-5 [&>*]:min-w-0 lg:grid-cols-[minmax(0,1fr)_360px]">
            <Panel title="Codes">
              {rows.length === 0 ? <p className="text-sm text-mid">No codes yet.</p> : (
                <ul className="divide-y divide-border text-sm" data-testid="promos">{rows.map((c) => (
                  <li key={c.id} className="flex flex-wrap items-center justify-between gap-3 py-2">
                    <div><p className="font-semibold text-black">{c.code} <span className="font-normal text-mid">{c.label}</span></p>
                      <p className="text-xs text-mid">{c.percent_bp ? `${c.percent_bp / 100} percent off${c.max_off_cents ? `, up to ${dollarsCents(c.max_off_cents)}` : ''}` : `${dollarsCents(c.amount_cents)} off`}{c.first_run_only ? ', first run only' : ''}, used {c.uses}{c.max_uses ? ` of ${c.max_uses}` : ''}{c.ends_at ? `, ends ${when(c.ends_at)}` : ''}{c.source === 'greeting' ? ', once for each advertiser' : c.source === 'game' ? `, won in the game${c.for ? ` by ${c.for}` : ''}` : ''}{c.active ? '' : ', switched off'}</p></div>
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
          </div>) },
        { id: 'greetings', label: 'Holiday greetings', panel: (
          <Panel>
            {said && SAID[said] && <p role={said === 'saved' ? 'status' : 'alert'} className={`mb-3 text-sm font-semibold ${said === 'saved' ? 'text-black' : 'text-red-700'}`}>{SAID[said]}</p>}
            {greetings.hold && greetings.settings.enabled && <p className="mb-3 text-sm text-black">{HOLD[greetings.hold]}</p>}
            <GreetingsAdmin data={greetings} points={false} save={admin ? saveGreeting : undefined} />
          </Panel>) }
      ]} />
    </>
  )
}
