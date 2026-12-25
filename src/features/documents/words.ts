import { calendarDay, dayClock } from '@/lib/clock'
import type { DocRow } from './model'

/** Who each role finds in the search of the signer. */
export const FIND: Record<string, string> = { admin: 'an advertiser, distributor or print partner', sales: 'an advertiser', ops: 'a distributor or print partner', finance: 'someone' }
/** The last thing that happened, for the list and the phone app. */
export function stateLine(d: Pick<DocRow, 'state' | 'created_at' | 'sent_at' | 'opened_at' | 'signed_at' | 'withdrawn_at' | 'expires_at'>): string {
  const at = (iso: string | null) => (iso ? dayClock(iso) : '')
  switch (d.state) {
    case 'draft': return `Uploaded ${at(d.created_at)}`
    case 'sent': return `Sent ${at(d.sent_at)}, not opened yet`
    case 'opened': return `Opened ${at(d.opened_at)}, not signed yet`
    case 'signed': return `Signed ${at(d.signed_at)}`
    case 'withdrawn': return `Withdrawn ${at(d.withdrawn_at)}`
    default: return `The link ended ${d.expires_at ? calendarDay(d.expires_at) : ''}`
  }
}
