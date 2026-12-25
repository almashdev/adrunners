import { dollarsCents } from '../../lib/money.ts'

/** The latest e-Transfer an advertiser told us about (0108), as the database gives it. */
export interface Told { status: string; amount_cents: number; at: string }

/** What the advertiser reads about it on the pay page, their request page and in the app. Nothing once it is settled. */
export function transferWords(t: Told | null | undefined): { waiting: boolean; message: string } | null {
  if (t?.status === 'waiting') return { waiting: true, message: `You told us you sent ${dollarsCents(t.amount_cents)} by e-Transfer. We check the bank and write to you as soon as it is in. Please do not send it again.` }
  if (t?.status === 'not_found') return { waiting: false, message: `We looked for your e-Transfer of ${dollarsCents(t.amount_cents)} and did not find it. Check with your bank that it went to the right address, then tell us again.` }
  return null
}
