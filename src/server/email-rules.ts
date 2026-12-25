import 'server-only'
import type { EmailRuleRow } from '@almash/kit/ui'
import { CATALOGUE, isEmailCode } from '@/emails/catalogue'
import { rpc } from '@/server/db'

/** An Admin's own email rules, for the site and the app. An email without a rule of its own is named by when it is sent. */
export async function emailRules(staffId: string): Promise<EmailRuleRow[]> {
  const rows = await rpc<EmailRuleRow[]>('admin_email_rules_read', { p_by: staffId })
  return rows.map((r) => ({ ...r, label: r.label ?? (isEmailCode(r.template) ? CATALOGUE[r.template].trigger : null) }))
}
