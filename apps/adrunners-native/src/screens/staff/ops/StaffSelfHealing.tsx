import { useCallback, useState } from 'react';
import { View } from 'react-native';
import { Button, Field, Note, P } from '../../../ui';
import { when } from '../words';
import { space } from '../../../theme';
import type { RouteProps } from '../../registry';
import { opsApi } from './native';
import { Line, OpsPage, Panel } from './parts';
import { crawlerVerdict, healLines, healSections, type HealStatus, type HealIncident } from './heal';

function Say({ r }: { r: { ok: boolean; m: string } | null }) { return r ? <Note kind={r.ok ? 'ok' : 'bad'}>{r.m}</Note> : null; }

function Needs({ i, status, onDone }: { i: HealIncident; status: HealStatus; onDone: () => void }) {
  const [note, setNote] = useState('');
  const [fix, setFix] = useState('');
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<{ ok: boolean; m: string } | null>(null);
  const run = async (b: Parameters<typeof opsApi.healAct>[0]) => { setBusy(true); setSaid(null); const r = await opsApi.healAct(b); setBusy(false); if (r.ok) { setSaid({ ok: true, m: r.data.message }); onDone(); } else setSaid({ ok: false, m: r.error }); };
  return (
    <View style={{ gap: space.s }}>
      <Line sub={[i.escalation_reason, i.detail].filter(Boolean).join('. ')}>{`#${i.number} ${i.title}${i.money ? ' (money)' : ''}`}</Line>
      {healLines(i, when).map((t) => <P key={t} quiet>{t}</P>)}
      <Field label="What fixed it" value={note} onChangeText={setNote} maxLength={1000} />
      <Button kind="quiet" title="Resolve" busy={busy} disabled={note.trim().length < 3} onPress={() => run({ what: 'resolve', incident: i.id, note: note.trim() })} />
      {i.money ? null : (
        <>
          <P quiet>Fix to run next time</P>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
            {status.actions.map((a) => <Button key={a.key} kind={fix === a.key ? 'primary' : 'quiet'} title={a.label} onPress={() => setFix(a.key)} />)}
          </View>
          <Button title="Save as fix" busy={busy} disabled={!fix} onPress={() => run({ what: 'save_fix', incident: i.id, action: fix })} />
        </>)}
      <Say r={said} />
    </View>
  );
}

function Toggle({ id, on, onDone }: { id: string; on: boolean; onDone: () => void }) {
  const [said, setSaid] = useState<{ ok: boolean; m: string } | null>(null);
  return <View style={{ gap: space.xs }}><Button kind="quiet" title={on ? 'Switch off' : 'Switch on'} onPress={async () => { const r = await opsApi.healAct({ what: 'toggle', id, enabled: !on }); setSaid(r.ok ? { ok: true, m: r.data.message } : { ok: false, m: r.error }); if (r.ok) onDone(); }} /><Say r={said} /></View>;
}

/** /staff/self-healing (Admin only): what the site fixed by itself, what it could not, and the fix library. */
export function StaffSelfHealing({ path }: RouteProps) {
  const load = useCallback(async () => { const r = await opsApi.heal(); return r.ok ? { ok: true as const, data: r.data as unknown as HealStatus } : r; }, []);
  return (
    <OpsPage path={path.split('?')[0]!} title="Self-healing" load={load} sub="The site fixes its own problems from this library of fixes. What it cannot fix is listed first, with what was tried. Money is never fixed automatically.">
      {(s, reload) => {
        const { needs, fixing, fixed } = healSections(s);
        const c = s.counts;
        return (
          <View style={{ gap: space.m }}>
            <P>{`${c.escalated} need you, ${c.open} being fixed, ${c.healed_7d} fixed this week (${c.healed_by_playbook_7d} by a fix), ${c.attempts_7d} fixes run this week.`}</P>
            <Panel title="Needs you">{needs.length === 0 ? <P quiet>Nothing. Every problem this week cleared by itself or with a fix.</P> : needs.map((i) => <Needs key={i.id} i={i} status={s} onDone={reload} />)}</Panel>
            <Panel title="Being fixed">{fixing.length === 0 ? <P quiet>Nothing right now.</P> : fixing.map((i) => <Line key={i.id} sub={`${i.attempts} tried, last seen ${when(i.last_seen)}`}>{`#${i.number} ${i.title}`}</Line>)}</Panel>
            <Panel title="Fixed in the last 7 days">{fixed.length === 0 ? <P quiet>Nothing needed fixing.</P> : fixed.map((i) => <Line key={i.id} sub={i.healed_by === 'playbook' ? 'by a fix' : i.healed_by === 'staff' ? `by an Admin: ${i.resolution_note ?? ''}` : 'cleared by itself'}>{`#${i.number} ${i.title}`}</Line>)}</Panel>
            <Panel title="Fix library">
              {s.playbooks.map((p) => (
                <View key={p.id} style={{ gap: space.xs }}>
                  <Line sub={`${p.action_label}; ${p.successes} fixed, ${p.failures} failed${p.disabled_reason ? `; ${p.disabled_reason}` : ''}`}>{p.title}</Line>
                  <Toggle id={p.id} on={p.enabled} onDone={reload} />
                </View>))}
            </Panel>
            {s.crawlers ? (
              <Panel title="Search engine crawlers (24 hours)">
                <P>{crawlerVerdict(s.crawlers)}</P>
                {s.crawlers.day.map((d) => <P key={d.engine} quiet>{`${d.engine === 'google' ? 'Googlebot' : 'Bingbot'}: ${d.hits} visits, ${d.avg_ms} ms on average, ${d.e5xx} server errors, ${d.slow} slow`}</P>)}
                {s.crawlers.failing.map((f) => <P key={`${f.status} ${f.path}`} quiet>{`${f.path}: ${f.count} answers ${f.status}, last ${when(f.last)}`}</P>)}
                {s.crawlers.days.length ? <P quiet>{`Googlebot by day: ${s.crawlers.days.map((d) => `${d.day} ${d.hits} visits, ${d.e5xx} errors`).join('; ')}`}</P> : null}
                <P quiet>Counted at the server for crawlers verified by their address. Answers Cloudflare served from its cache do not reach the server.</P>
              </Panel>) : null}
            <Panel title="The server">
              <P quiet>{s.server.reported_at ? `Last report ${when(s.server.reported_at)}: build ${s.server.web_tag ?? 'unknown'}, ${s.server.web_health ?? 'health unknown'}, disk ${s.server.disk_pct ?? '?'}% used, certificate ${s.server.cert_days ?? '?'} days left.` : 'The heal agent on the server has not reported yet. Server fixes wait until it does.'}</P>
              <P quiet>{s.note}</P>
            </Panel>
          </View>);
      }}
    </OpsPage>
  );
}
