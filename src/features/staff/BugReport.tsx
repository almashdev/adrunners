'use client'

import '@almash/kit/bug-report/bug-report.css'
import { BugReportButton } from '@almash/kit/bug-report/button'

// "Report a bug" in the staff header (0069, kit bug-report): a picture of the page, what happened, how bad, and the last errors
// go to the Admins. The kit copies the button above any open pop-up and shows it as a left-edge tab on a phone.
const BTN = 'inline-flex items-center justify-center gap-1.5 [&_svg]:size-4 [&_svg]:flex-none min-h-[36px] rounded-lg border border-white/25 px-3 font-semibold'
export function BugReport() {
  return <BugReportButton portal="staff" mineHref="/staff/bug-reports" buttonClass={BTN} primaryClass="min-h-[44px] rounded-lg bg-brand px-4 font-semibold text-white" />
}
