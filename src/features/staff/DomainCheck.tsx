import { SITE_DOMAIN, wrongDomain } from '@/lib/domain'
import { Act } from './Act'
import { Panel } from './ui'

// Shown only while a saved address points at another domain than the one this server runs on (src/lib/domain.ts).
const LABEL: Record<string, string> = { site_origin: 'Website address', support_email: 'Support email', from_email: 'Sender of every email', staff_alert_email: 'Staff alert email', etransfer_email: 'e-Transfer email' }
export function DomainCheck({ settings }: { settings: Array<{ key: string; value: string | number | boolean | object }> }) {
  const wrong = wrongDomain(Object.fromEntries(settings.map((s) => [s.key, s.value])), SITE_DOMAIN)
  if (!wrong.length) return null
  return (
    <Panel title="Addresses on another domain">
      <p className="mb-3 text-sm text-mid" role="status" data-testid="domain-check">This site runs on {SITE_DOMAIN}. These saved settings name another domain. Change each one, or leave it if that is on purpose. Set up a new email address before you use it here.</p>
      <ul className="space-y-3">{wrong.map((w) => (
        <li key={w.key} className="rounded-lg border border-red-700/30 p-3"><p className="text-sm font-semibold text-black">{LABEL[w.key]}</p><p className="mb-2 break-all text-sm text-red-700">Now: {w.now}</p>
          <Act action="setting_set" hidden={{ key: w.key, _kind: 'string', value: w.want }} label={`Use ${w.want}`} quiet /></li>))}</ul>
    </Panel>
  )
}
