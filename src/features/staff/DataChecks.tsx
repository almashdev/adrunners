import '@almash/kit/data-checks/data-checks.css'
import { readIssues, type DataIssue } from '@almash/kit/data-checks'
import { DataCheckPopup } from '@almash/kit/data-checks/popup'
import { RemindForm } from '@/features/choices/StaffForms'
import { Act } from './Act'
import { sinput } from './classes'

// Data checks (REQ-029, kit data-checks): a warning is put off (Remind me later) or marked correct with the reason; a
// blocking one has to be fixed. The reminder emails the person what to fix, once a day at most.
export function AnswerForms({ issue, subjectId }: { issue: DataIssue; subjectId: string }) {
  return (
    <div className="flex flex-wrap items-end gap-2">
      <Act action="data_check_answer" quiet label="Remind me later" hidden={{ key: issue.key, subject_id: subjectId, answer: 'later' }} />
      <Act action="data_check_answer" quiet label="It is correct" className="flex flex-wrap items-end gap-2" hidden={{ key: issue.key, subject_id: subjectId, answer: 'correct' }}>
        <label className="text-sm font-semibold text-black">Why it is correct<input name="reason" required minLength={5} maxLength={300} className={`${sinput} mt-1 w-64 max-w-full`} /></label>
      </Act>
    </div>
  )
}

/** The pop-up on an advertiser's or a distributor's staff page. */
export function StaffDataChecks({ issues, who, subject, subjectId, canRemind }: { issues: unknown; who: string; subject: 'advertiser' | 'distributor'; subjectId: string; canRemind: boolean }) {
  const list = readIssues(issues)
  if (!list.length) return null
  const answers = Object.fromEntries(list.map((i) => [i.key, <AnswerForms key={i.key} issue={i} subjectId={subjectId} />]))
  return <DataCheckPopup issues={list} who={who} answers={answers}>{canRemind ? <RemindForm id={subjectId} subject={subject} /> : null}</DataCheckPopup>
}
