import 'server-only'
import { sendLeadEmail, type LeadEmailResult } from '@almash/kit/email'
import { batchText, type BatchRow } from '@/features/unanswered/model'
import { Refusal } from './db'
import { investorDeps } from './investor'
import { door, type DoorStaff } from './staff'

const refusal = (e: unknown) => (e instanceof Refusal ? e.message : null)
const nameOf = async (staff: DoorStaff) => (await door<{ name: string }>(staff, 'staff_read', 'whoami')).name

/** One email a person writes from a lead, an advertiser or a slot request (0203: a request keeps it in its notes). The database says who may. */
export async function writeEmail(staff: DoorStaff, o: { id: string; booking?: string; subject: string; body: string; since?: string }, from?: string): Promise<LeadEmailResult> {
  return sendLeadEmail({ brand: investorDeps().brand, id: o.id, subject: o.subject, body: o.body, from: from ?? (await nameOf(staff)), refusal,
    send: (p) => door(staff, 'staff_do', 'lead_email', { ...p, ...(o.booking ? { booking: o.booking } : {}), ...(o.since ? { since: o.since } : {}) }) })
}

export const BATCH_MAX = 50
/** One answer to several people on Unanswered (0204). The list is read again now, so somebody who was answered or opted out since the
 *  dry run is left out, and each message goes through the same door as one written by hand. */
export async function answerBatch(staff: DoorStaff, v: { subject: string; body: string; keys: string[] }): Promise<LeadEmailResult> {
  const subject = v.subject.trim(), body = v.body.trim(), keys = [...new Set(v.keys)]
  if (body.length < 2 || body.length > 2000) return { ok: false, message: 'Write a message of 2 to 2,000 characters.' }
  if (!keys.length) return { ok: false, message: 'Tick at least one person.' }
  if (keys.length > BATCH_MAX) return { ok: false, message: `Tick ${BATCH_MAX} people at most.` }
  const rows = (await door<BatchRow[]>(staff, 'staff_read', 'answer_batch')).filter((r) => keys.includes(r.key) && !r.skip)
  if (!subject && rows.some((r) => r.channel === 'email')) return { ok: false, message: 'Write a subject for the emails.' }
  const long = rows.some((r) => r.channel === 'text' && batchText(body, r.first).length > 500)
  if (long) return { ok: false, message: 'A text is 500 characters at most. Write less, or take out the people who get a text.' }
  const from = rows.some((r) => r.channel === 'email') ? await nameOf(staff) : ''
  let sent = 0, last = ''
  for (const r of rows) {
    const text = batchText(body, r.first)
    try {
      const done = r.channel === 'email' ? await writeEmail(staff, { id: r.send_id!, subject: batchText(subject, r.first), body: text, since: r.since }, from)
        : (await door(staff, 'staff_do', 'text_send', { ...(r.kind === 'lead' ? { phone: r.to } : { thread: r.send_id }), body: text, since: r.since }), { ok: true, message: '' })
      if (done.ok) sent += 1; else last = done.message
    } catch (e) { last = refusal(e) ?? 'One message did not go. Look at who still waits.' }
  }
  const left = keys.length - sent
  if (!sent) return { ok: false, message: last || 'Nobody on your list still waits for an answer. Nothing was sent.' }
  return { ok: true, message: `Sent to ${sent} ${sent === 1 ? 'person' : 'people'}.${left ? ` ${left} left out.${last ? ` ${last}` : ' They were answered or may not be written to.'}` : ''}` }
}
