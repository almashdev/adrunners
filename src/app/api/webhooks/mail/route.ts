import { takeMail } from '@almash/kit/mail-in'
import { env } from '@/lib/env'
import { SITE_DOMAIN } from '@/lib/domain'
import { rpc } from '@/server/db'

// An email to one of our desks (0178). Cloudflare hands each one to the mail worker, which signs it with MAIL_IN_SECRET and sends it here;
// anything unsigned is refused, and without the secret the door is shut. It shows in the staff inbox, an answer to an email of ours in the
// same conversation. A failure answers 500, so the worker sends it again.
export const dynamic = 'force-dynamic'
const DESKS = ['hello', 'support', 'billing', 'privacy'].map((d) => `${d}@${SITE_DOMAIN}`)
const CUSTOMER = /\b(flyers?|door[- ]?hangers?|advertis\w*|slots?|(print|delivery) run|artwork|quotes?|deliver(y|ed)?|AR-?\d+)\b/i
export const POST = (req: Request): Promise<Response> => takeMail(req, { secret: env.mailInSecret, ours: DESKS, customer: CUSTOMER, file: (p) => rpc('inbox_mail_in', { p }) })
