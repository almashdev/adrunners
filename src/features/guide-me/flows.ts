// Guide me in AdRunners (0042; kit guide-me, as the Almash site has it): one step file a workflow (flows/*.json). The
// steps name data-guide="..." elements on the live screens; tests/unit/guide-me-flows.test.ts checks every name is there.
// docs/guide-me-coverage.md lists the coverage.
import type { Flow } from '@almash/kit/guide-me'
import quoteSlot from './flows/ar-quote-slot.json'
import moveBooking from './flows/ar-move-booking.json'
import reportProblem from './flows/ar-report-problem.json'
import advertiserQuote from './flows/ar-advertiser-quote.json'
import planRun from './flows/ar-plan-run.json'
import printOrder from './flows/ar-print-order.json'
import assignRoute from './flows/ar-assign-route.json'
import checkPhotos from './flows/ar-check-photos.json'
import recordPayment from './flows/ar-record-payment.json'
import matchBank from './flows/ar-match-bank.json'
import preparePayout from './flows/ar-prepare-payout.json'
import claimLead from './flows/ar-claim-lead.json'
import changeSetting from './flows/ar-change-setting.json'
import advertiserProof from './flows/ar-advertiser-proof.json'

// a person sees the ones of their role, in this order: their daily work first
export const FLOWS: Flow[] = [claimLead, quoteSlot, moveBooking, planRun, printOrder, assignRoute, checkPhotos, recordPayment, matchBank, preparePayout, changeSetting, reportProblem, advertiserQuote, advertiserProof] as Flow[]
