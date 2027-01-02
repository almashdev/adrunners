import { stop } from '@almash/kit/time'
/** Outreach to possible distributors and partners (0199): the row app.outreach_read returns, and the words around it. */
export interface Prospect { id: string; kind: 'person' | 'company' | 'partner'; name: string; email: string | null; phone: string | null; area: string | null; source: string; note: string | null; status: string; created_at: string; added_by: string | null
  approved_at: string | null; approved_by: string | null; sent_at: string | null; followed_at: string | null; replied_at: string | null; lead_id: string | null; stopped: boolean; message: { subject: string; body: string } }
export interface Outreach { on: boolean; daily: number; follow_days: number; sent_today: number; ready: boolean; rows: Prospect[] }
export const PROSPECT_KIND: Record<string, string> = { person: 'Person who could deliver', company: 'Delivery company', partner: 'Business that could refer others' }
export const PROSPECT_STATUS: Record<string, string> = { to_contact: 'To contact', contacted: 'Contacted', replied: 'Replied', joined: 'Joined', not_interested: 'Not interested', do_not_contact: 'Do not contact' }
/** What staff may set by hand, from where the row is now. */
export const nextStates = (p: Pick<Prospect, 'status'>): string[] => p.status === 'do_not_contact' ? [] : ['contacted', 'replied', 'joined', 'not_interested', 'do_not_contact'].filter((s) => s !== p.status && !(s === 'contacted' && p.status !== 'to_contact'))
/** The line under a name: what happened with the message. */
export function messageLine(p: Prospect, d: Pick<Outreach, 'on' | 'follow_days'>, when: (iso: string) => string): string {
  if (p.followed_at) return `We wrote ${when(p.sent_at!)} and sent the one reminder ${stop(when(p.followed_at))} Nothing more goes to them.`
  if (p.sent_at) return `We wrote ${stop(when(p.sent_at))}${p.status === 'contacted' ? d.follow_days > 0 ? ` One short reminder goes after ${d.follow_days} days without an answer.` : ' No reminder goes.' : ''}`
  if (p.status !== 'to_contact') return ''
  if (!p.email) return 'No email address: call them.'
  if (p.stopped) return 'This address asked us to stop, so no email goes.'
  return p.approved_at ? `Approved by ${p.approved_by ?? 'an Admin'}. ${d.on ? 'It goes in the next days, on a weekday.' : 'It waits until an Admin switches sending on.'}` : 'The message waits for an Admin to approve it.'
}
export const sendingLine = (d: Outreach): string => !d.on ? 'Sending is off. Nothing leaves until an Admin switches it on.' : !d.ready ? 'Sending waits for our web address and our mailing address in Settings. The law asks for both in the email.'
  : `Sending is on: ${d.sent_today} of ${d.daily} sent today, on weekdays from 9 AM to 5 PM.`
