import { Act } from './Act'
import { sinput } from './styles'

const lbl = 'text-xs font-semibold uppercase tracking-wide text-mid'
/** Ticked only after the page refused: the same money is on a bank email already. */
export const Anyway = ({ id }: { id: string }) => <label htmlFor={id} className="flex min-h-[44px] items-center gap-2 text-sm text-black"><input id={id} type="checkbox" name="anyway" className="h-5 w-5" />Record it anyway</label>

/** A payment that was typed in, or came from a bank email, put right (0184). No money moves and nothing is deleted. */
export function PutRight({ id, fromBank = false, tip = false }: { id: string; fromBank?: boolean; tip?: boolean }) {
  return (
    <details data-testid="put-right"><summary className="min-h-[44px] cursor-pointer py-2.5 text-sm font-semibold text-brand-dark">Put it right</summary>
      <Act action="payment_fix" hidden={{ payment_id: id, ...(tip ? { do: 'take_back' } : {}) }} label={tip ? 'Take it back' : 'Put it right'} quiet guide="payment-fix" className="space-y-2">
        <p className="text-xs text-mid">No money moves. The payment stays in the history and the advertiser gets one email.</p>
        {!tip && <div><label className={lbl} htmlFor={`fix_do_${id}`}>What to do</label><select id={`fix_do_${id}`} name="do" required defaultValue="" className={sinput}><option value="" disabled>Choose</option>
          <option value="take_back">Take it back: the money did not come in</option><option value="move">Move it to another slot</option>{!fromBank && <option value="amount">Change the amount</option>}</select></div>}
        {!tip && <div><label className={lbl} htmlFor={`fix_to_${id}`}>Slot it belongs to (only to move it)</label><input id={`fix_to_${id}`} name="to" maxLength={40} autoComplete="off" placeholder="AR-10001" className={sinput} /></div>}
        {!tip && !fromBank && <div><label className={lbl} htmlFor={`fix_am_${id}`}>Right amount, dollars (only to change it)</label><input id={`fix_am_${id}`} name="amount" inputMode="decimal" maxLength={12} className={sinput} /></div>}
        <div><label className={lbl} htmlFor={`fix_why_${id}`}>Why (the advertiser does not read this)</label><input id={`fix_why_${id}`} name="reason" required minLength={5} maxLength={300} className={sinput} /></div>
      </Act>
    </details>
  )
}

/** "The e-Transfer did not work": the advertiser reads the reason, with what is still to pay. */
export function TransferFailed({ hidden, id }: { hidden: Record<string, string>; id: string }) {
  return (
    <details><summary className="min-h-[44px] cursor-pointer py-2.5 text-sm font-semibold text-brand-dark">The e-Transfer did not work</summary>
      <Act action="etransfer_act" hidden={{ ...hidden, what: 'not_found' }} label="Tell the advertiser" quiet className="space-y-2">
        <div><label className={lbl} htmlFor={`tf_${id}`}>What went wrong (the advertiser reads this)</label><input id={`tf_${id}`} name="reason" required minLength={5} maxLength={300} placeholder="The security answer was wrong." className={sinput} /></div></Act>
    </details>
  )
}
