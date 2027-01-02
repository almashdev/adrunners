import { isoDay } from '@almash/kit/time'
import { Act } from './Act'
import { sinput } from './styles'
import { Panel, STATUS_WORD, when } from './ui'

export interface StepFixes { id: string; status: string; step_fix_no: string | null; step_fixes: Array<{ at: string; what: 'undo' | 'date'; from: string; to: string; was_at: string; new_at: string | null; reason: string; told: boolean; by: string | null }> }
const lbl = 'block text-sm font-semibold text-black'
const ReasonAndTell = ({ id }: { id: string }) => (<>
  <label className={lbl}>Why<input name="reason" required minLength={3} maxLength={500} className={`${sinput} mt-1`} /></label>
  <label htmlFor={id} className="flex min-h-[44px] items-center gap-3 text-sm text-black"><input id={id} type="checkbox" name="tell" value="true" className="h-5 w-5 accent-brand-dark" />Tell the advertiser by email</label></>)

/** The last step put right (0204): undone, or given its real day. Operations and Admins. Nobody is told unless the box is ticked. */
export function StepFix({ b, can }: { b: StepFixes; can: boolean }) {
  const open = can && !['requested', 'quoted', 'cancelled'].includes(b.status), word = STATUS_WORD[b.status] ?? b.status
  if (!open && b.step_fixes.length === 0) return null
  return (
    <Panel title="Put the last step right">
      {open && (b.step_fix_no ? <p className="text-sm text-mid">{b.step_fix_no}</p> : (
        <div className="grid gap-6 md:grid-cols-2" data-testid="step-fix">
          <Act action="booking_step_fix" hidden={{ id: b.id, what: 'undo', step: b.status }} label={`Undo: ${word}`} quiet className="space-y-2"><p className="text-sm text-mid">It was pressed by mistake. The slot goes back one step.</p><ReasonAndTell id="undo-tell" /></Act>
          <Act action="booking_step_fix" hidden={{ id: b.id, what: 'date', step: b.status }} label="Save the real day" quiet className="space-y-2"><p className="text-sm text-mid">It happened on another day than it was pressed.</p>
            <label className={lbl}>{word} on<input type="date" name="on" required max={isoDay()} className={`${sinput} mt-1`} /></label><ReasonAndTell id="date-tell" /></Act>
        </div>))}
      {b.step_fixes.length > 0 && <ul className="mt-3 space-y-1 text-sm text-mid" data-testid="step-fixes">{b.step_fixes.map((f) => (
        <li key={f.at}>{when(f.at)}: {f.what === 'undo' ? `${STATUS_WORD[f.from] ?? f.from} of ${when(f.was_at)} undone` : `${STATUS_WORD[f.from] ?? f.from} put on ${when(f.new_at)}, was ${when(f.was_at)}`}{f.by ? `, by ${f.by}` : ''}. {f.reason}{/[.!?]$/.test(f.reason) ? '' : '.'} {f.told ? 'The advertiser was told.' : 'Nobody was told.'}</li>))}</ul>}
    </Panel>
  )
}
