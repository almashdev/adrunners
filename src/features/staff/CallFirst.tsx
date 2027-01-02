import { CallResult } from '@almash/kit/leads/call'
import '@almash/kit/leads/leads.css'
import { callResult } from '@/server/actions/staff'
import { Act } from './Act'
import { CallButton } from './CallButton'
import { sbtn2 } from './styles'

/** What a lead still needs before the first email or quote (app.lead_call_first). `wait`: somebody else does it. */
export interface CallFirstState { lead: string; need: 'call' | 'take' | 'wait'; mine?: boolean; words: string }

/** In place of the email or quote button: why it waits, with the button that does the missing step. `back` is the page to return to. */
export function CallFirst({ s, back }: { s: CallFirstState; back?: string }) {
  return (
    <section aria-label="Call first" className="mt-2 space-y-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm" data-testid="call-first">
      <p className="font-semibold text-amber-900">{s.words}</p>
      {s.need !== 'wait' && <div className="flex flex-wrap items-center gap-2">
        {s.need === 'call' && s.mine ? <CallButton kind="lead" id={s.lead} className={sbtn2} /> : <Act action="lead_take" hidden={{ id: s.lead }} label="Take it" quiet />}
        {s.need === 'call' && <NoCall id={s.lead} />}
      </div>}
      {s.need === 'call' && <CallResult id={s.lead} act={callResult} hidden={back ? { back } : undefined} />}
    </section>
  )
}

/** They asked us not to call: kept on the lead, so the email and the quote may go and the call button stops. */
export const NoCall = ({ id, on = true }: { id: string; on?: boolean }) => <Act action="lead_no_call" hidden={{ id, on: String(on) }} label={on ? 'They asked us not to call' : 'They may be called again'} quiet />
