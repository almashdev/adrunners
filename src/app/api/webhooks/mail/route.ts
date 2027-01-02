import { takeMail } from '@almash/kit/mail-in'
import { env } from '@/lib/env'
import { mailDesks } from '@/lib/mail-desks'
import { setting } from '@/lib/site-types'
import { rpc } from '@/server/db'
import { siteData } from '@/server/site'

// An email to one of our desks (0179). Cloudflare hands each one to the mail worker, which signs it with MAIL_IN_SECRET and sends it here;
// anything unsigned is refused, and without the secret the door is shut. It shows in the staff inbox, an answer to an email of ours in the
// same conversation. The bank's "you received an e-Transfer" email is matched with what an advertiser owes instead (0184). A failure answers 500, so the worker sends it again.
export const dynamic = 'force-dynamic'
const CUSTOMER = /\b(flyers?|door[- ]?hangers?|advertis\w*|slots?|(print|delivery) run|artwork|quotes?|deliver(y|ed)?|AR-?\d+)\b/i
export async function POST(req: Request): Promise<Response> {
  const site = await siteData(), pay = setting(site, 'etransfer_email')
  return takeMail(req, { secret: env.mailInSecret, ours: mailDesks(pay, setting(site, 'support_email')), payTo: [pay].filter(Boolean), customer: CUSTOMER, file: (p) => rpc('inbox_mail_in', { p }), receipt: (p) => rpc('bank_receipt_take', { p }) })
}
