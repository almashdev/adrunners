import '@almash/kit/learn/learn.css'
import { settingKind } from '@/features/staff/setting-kind'
import { AdminEmailRules, type EmailRuleRow } from '@almash/kit/ui'
import { redirect } from 'next/navigation'
import { rpc } from '@/server/db'
import { emailRuleSet } from '@/server/actions/heal'
import { Act } from '@/features/staff/Act'
import { sinput } from '@/features/staff/styles'
import { AreaMapUpload } from '@/features/staff/AreaMapUpload'
import { DomainCheck } from '@/features/staff/DomainCheck'
import { Panel, Table, td, Title, when } from '@/features/staff/ui'
import { door, requireStaff, ROLE_LABEL, type Role } from '@/server/staff'

interface Settings { settings: Array<{ key: string; value: string | number | boolean | object; label: string; section: string }>
  areas: Array<{ id: string; name: string; dist_mult: number; households: number | null; dwellings_houses: number | null; data_source: string | null; active: boolean; slug: string; map_type: string | null; map_label: string | null }>
  rates: Array<{ kind: string; key: string; value: number }>; staff: Array<{ id: string; name: string; role: string; active: boolean; last_sign_in_at: string | null }>
  audit: Array<{ at: string; by: string; action: string; subject: string | null }> }
const RATE_KIND: Record<string, string> = { print_base: 'Print, dollars per piece', color_mult: 'Colour multiplier', sides_mult: 'Sides multiplier', paper_add: 'Paper, dollars added per piece', qty_break: 'Quantity break multiplier', freq_mult: 'Frequency multiplier' }

export default async function SettingsPage() {
  const staff = await requireStaff('/staff/settings')
  if (staff.role !== 'admin') redirect('/staff')
  const [s, emailRules] = await Promise.all([door<Settings>(staff, 'admin_read', 'settings'), rpc<EmailRuleRow[]>('admin_email_rules_read', { p_by: staff.id })])
  const sections = [...new Set(s.settings.map((x) => x.section))]
  return (
    <>
      <Title sub="Admin only. Every change is in the audit log below.">Settings</Title>
      <div className="space-y-5">
        <DomainCheck settings={s.settings} />
        <div className="lr"><AdminEmailRules rows={emailRules} set={emailRuleSet} /></div>
        {sections.map((sec) => (
          <Panel key={sec} title={sec.charAt(0).toUpperCase() + sec.slice(1)}>
            <ul className="space-y-3">
              {s.settings.filter((x) => x.section === sec).map((x) => (
                <li key={x.key}>
                  <Act action="setting_set" hidden={{ key: x.key, _kind: settingKind(x.value) }} label="Save" quiet className="grid items-end gap-2 sm:grid-cols-[1fr_auto]">
                    <div><label className="text-xs font-semibold uppercase tracking-wide text-mid" htmlFor={`s-${x.key}`}>{x.label}</label>
                      {typeof x.value === 'boolean'
                        ? <select id={`s-${x.key}`} name="value" defaultValue={String(x.value)} className={sinput}><option value="true">On</option><option value="false">Off</option></select>
                        : settingKind(x.value) === 'object' ? <textarea id={`s-${x.key}`} name="value" defaultValue={JSON.stringify(x.value)} rows={2} spellCheck={false} className={`${sinput} font-mono text-sm`} />
                        : <input id={`s-${x.key}`} name="value" defaultValue={Array.isArray(x.value) ? x.value.join(', ') : String(x.value)} inputMode={typeof x.value === 'number' ? 'decimal' : undefined} className={sinput} />}</div>
                  </Act>
                </li>
              ))}
            </ul>
          </Panel>
        ))}
        <Panel title="Rate card">
          <ul className="grid gap-3 md:grid-cols-2">
            {s.rates.map((r) => (
              <li key={`${r.kind}-${r.key}`}><Act action="rate_set" hidden={{ kind: r.kind, key: r.key }} label="Save" quiet className="grid items-end gap-2 grid-cols-[1fr_auto]">
                <div><label className="text-xs font-semibold uppercase tracking-wide text-mid" htmlFor={`r-${r.kind}-${r.key}`}>{RATE_KIND[r.kind]}: {r.key}</label><input id={`r-${r.kind}-${r.key}`} name="value" inputMode="decimal" defaultValue={String(r.value)} className={sinput} /></div></Act></li>
            ))}
          </ul>
        </Panel>
        <Panel title="Areas">
          <p className="mb-3 text-sm text-mid">Households and houses come from a named source (for example Statistics Canada, Census 2021). Leave them empty until you have the real figure: search pages show only what is filled in.</p>
          <ul className="space-y-4">
            {s.areas.map((a) => (
              <li key={a.id}><Act action="area_set" hidden={{ id: a.id }} label={`Save ${a.name}`} quiet className="grid items-end gap-2 md:grid-cols-[1fr_1fr_1fr_2fr_auto]">
                <div><label className="text-xs font-semibold uppercase tracking-wide text-mid" htmlFor={`m-${a.id}`}>{a.name}: price multiplier</label><input id={`m-${a.id}`} name="dist_mult" inputMode="decimal" defaultValue={String(a.dist_mult)} className={sinput} /></div>
                <div><label className="text-xs font-semibold uppercase tracking-wide text-mid" htmlFor={`h-${a.id}`}>Households</label><input id={`h-${a.id}`} name="households" inputMode="numeric" defaultValue={a.households ?? ''} className={sinput} /></div>
                <div><label className="text-xs font-semibold uppercase tracking-wide text-mid" htmlFor={`d-${a.id}`}>Houses</label><input id={`d-${a.id}`} name="dwellings_houses" inputMode="numeric" defaultValue={a.dwellings_houses ?? ''} className={sinput} /></div>
                <div><label className="text-xs font-semibold uppercase tracking-wide text-mid" htmlFor={`src-${a.id}`}>Source of the figures</label><input id={`src-${a.id}`} name="data_source" defaultValue={a.data_source ?? ''} className={sinput} /></div>
              </Act>
              <AreaMapUpload areaId={a.id} slug={a.slug} name={a.name} hasMap={!!a.map_type} label={a.map_label} /></li>
            ))}
          </ul>
        </Panel>
        <Panel title="Staff">
          <p className="mb-3 text-sm text-mid">People and roles are managed in the Almash hub. Switching access off here ends that person's AdRunners session at once.</p>
          <Table head={['Name', 'Role', 'Last sign-in', 'Access']}>
            {s.staff.map((p) => (<tr key={p.id}><td className={td}>{p.name}</td><td className={td}>{ROLE_LABEL[p.role as Role] ?? p.role}</td><td className={td}>{when(p.last_sign_in_at)}</td>
              <td className={td}>{p.id === staff.id ? 'You' : <Act action="staff_active" hidden={{ id: p.id, active: String(!p.active) }} label={p.active ? 'Switch off' : 'Switch on'} quiet />}</td></tr>))}
          </Table>
        </Panel>
        <Panel title="Audit log (last 100)">
          <ul className="space-y-1 text-sm text-mid">{s.audit.map((l, i) => <li key={i}>{when(l.at)}: {l.by}, {l.action.replace('_', ' ')}{l.subject ? `, ${l.subject.replace(/_/g, ' ')}` : ''}</li>)}</ul>
        </Panel>
      </div>
    </>
  )
}
