// Guide me in AdRunners (0042; kit guide-me, as the Almash site has it): one step file a workflow (flows/*.json). The
// steps name data-guide="..." elements on the live screens; tests/unit/guide-me-flows.test.ts checks every name is there.
// docs/guide-me-coverage.md lists the coverage.
import type { Flow } from '@almash/kit/guide-me'
import quoteSlot from './flows/ar-quote-slot.json'
import moveBooking from './flows/ar-move-booking.json'
import reportProblem from './flows/ar-report-problem.json'
import advertiserQuote from './flows/ar-advertiser-quote.json'

export const FLOWS: Flow[] = [quoteSlot, moveBooking, reportProblem, advertiserQuote] as Flow[]
