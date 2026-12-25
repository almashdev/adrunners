'use client'

import '@almash/kit/bug-report/bug-report.css'
import { BugReportButton } from '@almash/kit/bug-report/button'
import { staffUploads } from '@/features/uploads/queue'
import { TOOL } from './tool'

// "Report a bug" in the staff header (0069, kit bug-report): a picture of the page, what happened, how bad, and the last errors
// go to the Admins. The kit copies the button above any open pop-up and shows it as a left-edge tab on a phone.
export function BugReport() {
  return <BugReportButton uploads={staffUploads} portal="staff" mineHref="/staff/bug-reports" buttonClass={TOOL} primaryClass="min-h-[44px] rounded-lg bg-brand px-4 font-semibold text-white" />
}
