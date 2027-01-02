import { isoDay } from '@almash/kit/time'
import { calendarDay } from '../../lib/clock.ts'

/** The words of a gift card on its page, in the account, on the staff page and in the app. */
export const GIFT_MOVE: Record<string, string> = { load: 'Paid', use: 'Used on a slot', back: 'Back on the card', out: 'Taken off the card' }
export function giftLine(g: { status: string; held: boolean; balance_cents: number; to_name: string | null; send_on: string | null }): string {
  if (g.status === 'waiting') return 'It works once it is paid in full.'
  if (g.status === 'closed') return 'This card is closed.'
  if (g.held) return 'On hold while its payment is looked at.'
  if (!g.balance_cents) return 'This card is used up.'
  const later = g.send_on && g.send_on > isoDay(new Date().toISOString())
  return later ? `Ready. It goes to ${g.to_name ?? 'the person you chose'} on ${calendarDay(g.send_on!)}.` : g.to_name ? `Ready, and sent to ${g.to_name}.` : 'Ready to use.'
}
