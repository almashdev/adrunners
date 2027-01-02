import { useState } from 'react';
import { View } from 'react-native';
import { Button, Columns, Field, Fold, H3, Note, P, Picks, Row, Said, success, SwitchRow } from '../../../ui';
import { go } from '../../../nav';
import { space } from '../../../theme';
import type { RouteProps } from '../../registry';
import { staffApi } from '../session';
import { when } from '../words';
import { opsApi } from './native';
import { AreaMap } from './AreaMap';
import { ActButton, ActForm, OpsPage, Panel } from './parts';
import { auditWho, auditWords, hasWords, manyLines, settingHint, settingLabel, settingWords } from './setting-words';
import { RATE_KIND, ROLE_WORD, settingKind, settingText } from './util';

interface Settings { settings: Array<{ key: string; value: string | number | boolean | object; label: string; section: string }>
  areas: Array<{ id: string; name: string; dist_mult: number; households: number | null; dwellings_houses: number | null; data_source: string | null; active: boolean; slug: string; map_type: string | null; map_label: string | null }>
  rates: Array<{ kind: string; key: string; value: number }>; staff: Array<{ id: string; name: string; role: string; active: boolean; last_sign_in_at: string | null }>
  audit: Array<{ at: string; by: string; action: string; subject: string | null }> }
interface EmailRule { template: string; label: string | null; default: 'now' | 'digest' | 'off'; mine: 'now' | 'digest' | 'off' | null; locked: boolean }
const WORD = { now: 'At once', digest: 'Daily email', off: 'Off' } as const;

interface OldFilesState { count: number; removed: number; last_at: string | null; rows: Array<{ id: string; name: string; url: string; bytes: number; until: string }> }
/** Order files past their keep-until date (0223): the list deletes nothing by itself, an Admin confirms exactly these files. */
function OldFiles({ d, onDone }: { d: OldFilesState; onDone: () => void }) {
  const n = d.rows.length, label = n === 1 ? 'Delete this file' : `Delete these ${n} files`;
  return (
    <Panel title="Order files past their date">
      <P quiet>{n === 0 ? 'No file is past its date. Set how many months files are kept under Order files above. 0 keeps them for ever.' : `${d.count === 1 ? '1 file is' : `${d.count} files are`} past the date you set.${d.count > n ? ` These are the ${n} oldest.` : ''} They stay until you confirm.`}</P>
      {d.rows.map((x, i) => <Row key={x.id} title={x.name} detail={`Kept until ${x.until}`} onPress={() => go(x.url)} last={i === n - 1} />)}
      {n > 0 ? <ActButton kind="danger" name="files_past_remove" label={label} p={{ lines: d.rows.map((x) => x.id).join(','), sure: 'yes' }} confirm="A deleted file cannot come back." onDone={onDone} /> : null}
    </Panel>
  );
}

/** One setting: its own value, its own Save, with the type it already has (the database refuses a change of type). */
function SettingRow({ s, onDone }: { s: Settings['settings'][number]; onDone: () => void }) {
  const shown = hasWords(s.key) ? settingWords(s.key, s.value) : settingText(s.value), hint = settingHint(s.key);
  const [v, setV] = useState(shown);
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<{ ok: boolean; m: string } | null>(null);
  async function save(value: string) {
    setBusy(true); setSaid(null);
    const r = await staffApi.act('setting_set', { key: s.key, value, kind: hasWords(s.key) ? 'words' : settingKind(s.value) });
    setBusy(false);
    if (r.ok) { success(); setSaid({ ok: true, m: r.data.message }); onDone(); } else setSaid({ ok: false, m: r.error });
  }
  return (
    <View style={{ gap: space.xs }}>
      {typeof s.value === 'boolean' ? (
        <SwitchRow label={s.label} value={v === 'true'} disabled={busy} onChange={(on) => { setV(String(on)); save(String(on)); }} />
      ) : (
        <>
          <Field label={settingLabel(s.key, s.label)} value={v} onChangeText={setV} keyboardType={typeof s.value === 'number' && !hasWords(s.key) ? 'decimal-pad' : 'default'} {...(manyLines(s.key) || (!hasWords(s.key) && settingKind(s.value) === 'object') ? { multiline: true, autoCapitalize: 'none' as const, autoCorrect: false } : {})} />
          {hint ? <P quiet>{hint}</P> : null}
          {v === shown ? null : <Button small title="Save" busy={busy} onPress={() => save(v)} />}
        </>)}
      {said ? <Said ok={said.ok}>{said.m}</Said> : null}
    </View>
  );
}

function RateRow({ r }: { r: Settings['rates'][number] }) {
  const [v, setV] = useState(String(r.value)); const [was, setWas] = useState(String(r.value));
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<{ ok: boolean; m: string } | null>(null);
  return (
    <View style={{ gap: space.xs }}>
      <Field label={`${RATE_KIND[r.kind] ?? r.kind}: ${r.key}`} value={v} onChangeText={setV} keyboardType="decimal-pad" />
      {v === was ? null : <Button small title="Save" busy={busy} onPress={async () => { setBusy(true); const a = await staffApi.act('rate_set', { kind: r.kind, key: r.key, value: v.trim() }); setBusy(false); setSaid(a.ok ? { ok: true, m: a.data.message } : { ok: false, m: a.error }); if (a.ok) setWas(v); }} />}
      {said ? <Said ok={said.ok}>{said.m}</Said> : null}
    </View>
  );
}

function EmailRules() {
  const [rows, setRows] = useState<EmailRule[] | null>(null);
  const [err, setErr] = useState('');
  const [said, setSaid] = useState('');
  async function open() { const r = await opsApi.emailRules(); if (r.ok) setRows(r.data.rows as unknown as EmailRule[]); else setErr(r.error); }
  async function set(template: string, mode: string) { const r = await opsApi.emailRule(template, mode); setSaid(r.ok ? r.data.message : r.error); open(); }
  return (
    <Panel title="Emails to you">
      <P quiet>Staff emails to an Admin come in one daily email at 07:00, except those you choose to get at once (at most 3 an hour; more wait for the daily email). Security codes, legal notices, pay and receipts always come at once. Everything still shows in the bell.</P>
      {rows === null ? <Button kind="quiet" title="Show my email settings" onPress={open} /> : rows.length === 0 ? <P quiet>No staff emails yet.</P> : rows.map((r) => (
        <View key={r.template} style={{ gap: space.xs }}>
          <H3>{r.label ?? r.template.replace(/^staff_/, '').replace(/_/g, ' ')}</H3>
          {r.locked ? <P quiet>Always at once</P> : (
            <Picks label="When it comes" value={r.mine ?? ''} onChange={(m) => set(r.template, m)} options={(['', 'now', 'digest', 'off'] as const).map((m) => ({ id: m as string, label: m === '' ? `Default (${WORD[r.default]})` : WORD[m] }))} />)}
        </View>))}
      {err ? <Note kind="bad">{err}</Note> : null}
      {said ? <Note kind="ok">{said}</Note> : null}
    </Panel>
  );
}

/** /staff/settings (Admin only): the settings table editor, rate card, areas with coverage maps, staff access and the audit log. */
export function StaffSettings({ path }: RouteProps) {
  return (
    <OpsPage path={path.split('?')[0]!} title="Settings" sub="Admin only. Every change is in the audit log below." load={async () => { const [s, f] = await Promise.all([staffApi.read<Settings>('settings'), staffApi.read<OldFilesState>('files_past')]); return s.ok && f.ok ? { ...s, data: { ...s.data, old: f.data } } : s.ok ? (f as typeof f & { ok: false }) : s; }}>
      {(s, reload, me) => {
        const sections = [...new Set(s.settings.map((x) => x.section))];
        return (
          <Columns gap={space.m}>
            <EmailRules />
            {sections.map((sec) => { const n = s.settings.filter((x) => x.section === sec).length; return (
              <Fold key={sec} title={sec === 'files' ? 'Order files' : sec.charAt(0).toUpperCase() + sec.slice(1)} detail={n === 1 ? '1 setting' : `${n} settings`}>
                {s.settings.filter((x) => x.section === sec).map((x) => <SettingRow key={x.key} s={x} onDone={reload} />)}
              </Fold>); })}
            <OldFiles d={s.old} onDone={reload} />
            <Panel title="Rate card">{s.rates.map((r) => <RateRow key={`${r.kind}-${r.key}`} r={r} />)}</Panel>
            <Panel title="Areas">
              <P quiet>Households and houses come from a named source (for example Statistics Canada, Census 2021). Leave them empty until you have the real figure: search pages show only what is filled in.</P>
              {s.areas.map((a) => (
                <View key={a.id} style={{ gap: space.s }}>
                  <ActForm title={`${a.name}: figures and price`} action="area_set" extra={{ id: a.id }} send={`Save ${a.name}`} onDone={reload}
                    initial={{ dist_mult: String(a.dist_mult), households: a.households === null ? '' : String(a.households), dwellings_houses: a.dwellings_houses === null ? '' : String(a.dwellings_houses), data_source: a.data_source ?? '' }}
                    fields={[{ name: 'dist_mult', label: `${a.name}: price multiplier`, kind: 'number' }, { name: 'households', label: 'Households', kind: 'number' }, { name: 'dwellings_houses', label: 'Houses', kind: 'number' }, { name: 'data_source', label: 'Source of the figures' }]} />
                  <AreaMap areaId={a.id} name={a.name} hasMap={!!a.map_type} label={a.map_label} onDone={reload} />
                </View>))}
            </Panel>
            <Panel title="Staff">
              <P quiet>People and roles are managed in the Almash hub. Switching access off here ends that person's AdRunners session at once.</P>
              {s.staff.map((p) => (
                <View key={p.id} style={{ gap: space.xs }}>
                  <P>{`${p.name}, ${ROLE_WORD[p.role] ?? p.role}. Last sign-in ${when(p.last_sign_in_at) || 'never'}`}</P>
                  {p.id === me.id ? <P quiet>You</P> : <ActButton label={p.active ? 'Switch off' : 'Switch on'} name="staff_active" p={{ id: p.id, active: String(!p.active) }} confirm={p.active ? `Switch off ${p.name}. Their session ends at once.` : `Switch on ${p.name}.`} onDone={reload} />}
                </View>))}
            </Panel>
            <Panel title="Audit log (last 100)">
              {s.audit.map((l, i) => <P key={i} quiet>{`${when(l.at)}: ${auditWho(l.by)}, ${auditWords(l.action, l.subject)}`}</P>)}
            </Panel>
          </Columns>);
      }}
    </OpsPage>
  );
}
