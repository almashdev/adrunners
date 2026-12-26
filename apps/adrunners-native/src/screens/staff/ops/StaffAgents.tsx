import { useState } from 'react';
import { View } from 'react-native';
import { Badge, Button, Field, Note, P } from '../../../ui';
import { space } from '../../../theme';
import type { RouteProps } from '../../registry';
import { when } from '../words';
import { agentState, SOURCE_WORDS, STATUS_WORDS, type AgentAsk, type AgentChange, type AgentItem, type AgentOverview, type AgentRole } from './agents';
import { opsApi } from './native';
import { Line, OpsPage, Panel } from './parts';

/** Sends one action and shows the server's own words under the button that asked. */
function useAct(onDone: () => void) {
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<{ ok: boolean; m: string } | null>(null);
  const run = async (b: AgentAsk) => { setBusy(true); setSaid(null); const r = await opsApi.agentsAct(b); setBusy(false); setSaid(r.ok ? { ok: true, m: r.data.message } : { ok: false, m: r.error }); if (r.ok) onDone(); return r.ok; };
  return { busy, run, say: said ? <Note kind={said.ok ? 'ok' : 'bad'}>{said.m}</Note> : null };
}

function Ask({ on, reload }: { on: AgentRole[]; reload: () => void }) {
  const [role, setRole] = useState(on[0]!.role);
  const [title, setTitle] = useState('');
  const [detail, setDetail] = useState('');
  const { busy, run, say } = useAct(reload);
  return (
    <Panel title="Ask an agent">
      {on.length > 1 ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>{on.map((r) => <Button key={r.role} kind={role === r.role ? 'primary' : 'quiet'} title={r.label} onPress={() => setRole(r.role)} />)}</View> : null}
      <Field label="What should it do" value={title} onChangeText={setTitle} maxLength={200} />
      <Field label="Details (optional)" value={detail} onChangeText={setDetail} maxLength={4000} multiline />
      <Button title="Ask" busy={busy} disabled={title.trim().length < 3} onPress={async () => { if (await run({ action: 'ask', role, title: title.trim(), detail: detail.trim() })) { setTitle(''); setDetail(''); } }} />
      {say}
    </Panel>
  );
}

function RoleCard({ r, admin, reload }: { r: AgentRole; admin: boolean; reload: () => void }) {
  const [note, setNote] = useState(r.note ?? '');
  const { busy, run, say } = useAct(reload);
  return (
    <Panel title={r.label}>
      <Badge kind={r.enabled && r.academy.trained ? 'ok' : 'accent'}>{agentState(r)}</Badge>
      <P quiet>{`Last 7 days: ${r.done_7d} done, ${r.handed_back_7d} given to a person, ${r.failed_7d} failed.${r.waiting !== null ? ` Waiting now: ${r.waiting}.` : ''}${r.preview_only ? ' It prepares changes and never makes them.' : ''}`}</P>
      {admin ? (
        <View style={{ gap: space.s }}>
          <Button kind="quiet" title={r.enabled ? 'Switch off' : 'Switch on'} busy={busy} disabled={!r.enabled && !(r.has_key && r.academy.trained)} onPress={() => run({ action: 'switch', role: r.role, on: !r.enabled })} />
          <Field label="Extra instructions" value={note} onChangeText={setNote} maxLength={2000} multiline />
          <Button kind="quiet" title="Save" busy={busy} disabled={note === (r.note ?? '')} onPress={() => run({ action: 'note', role: r.role, note })} />
        </View>) : null}
      {say}
    </Panel>
  );
}

function Item({ i, label, admin, reload }: { i: AgentItem; label: string; admin: boolean; reload: () => void }) {
  const { busy, run, say } = useAct(reload);
  return (
    <View style={{ gap: space.xs }}>
      <Line sub={`${i.number}, ${label}, ${SOURCE_WORDS[i.source]}${i.asked_by ? ` (${i.asked_by})` : ''}, ${when(i.finished_at ?? i.created_at)}`}>{i.title}</Line>
      <P>{`${STATUS_WORDS[i.status]}${i.outcome ? `: ${i.outcome}` : ''}`}</P>
      {i.status === 'queued' || i.status === 'running' ? <Button kind="quiet" title="Cancel" busy={busy} onPress={() => run({ action: 'cancel', id: i.id })} /> : null}
      {admin && (i.status === 'failed' || i.status === 'handed_back') ? <Button kind="quiet" title="Run again" busy={busy} onPress={() => run({ action: 'retry', id: i.id })} /> : null}
      {say}
    </View>
  );
}

function Change({ c, reload }: { c: AgentChange; reload: () => void }) {
  const { busy, run, say } = useAct(reload);
  return (
    <View style={{ gap: space.xs }}>
      <Line sub={c.meta}>{c.label ? `${c.what}: ${c.label}` : c.what}</Line>
      {c.lines.map((x) => <P key={x}>{x}</P>)}
      {c.end ? <P quiet>{c.end}</P> : null}
      {c.undo ? <Button kind="quiet" title="Undo" busy={busy} onPress={() => run({ action: 'undo', id: c.id })} /> : null}
      {say}
    </View>
  );
}

/** /staff/agents: one agent for each staff role. Staff ask their own agent; an Admin sees all their work and switches them (REQ-050). */
export function StaffAgents({ path }: RouteProps) {
  return (
    <OpsPage path={path.split('?')[0]!} title="Agents" load={opsApi.agents} sub="Agents answer and check ordinary work. A person decides everything else.">
      {(d: AgentOverview, reload) => {
        const on = d.roles.filter((r) => r.enabled);
        return (
          <View style={{ gap: space.m }}>
            {on.length ? <Ask on={on} reload={reload} /> : <P quiet>{`No agent is switched on. ${d.admin ? 'Switch one on below when it has passed its academy.' : 'An Admin switches them on.'}`}</P>}
            {d.roles.map((r) => <RoleCard key={r.role} r={r} admin={d.admin} reload={reload} />)}
            <Panel title={d.admin ? 'What the agents did' : 'Your requests, and what your agent gave to a person'}>
              {d.items.length ? d.items.map((i) => <Item key={i.id} i={i} label={d.roles.find((r) => r.role === i.role)?.label ?? i.role} admin={d.admin} reload={reload} />) : <P quiet>Nothing yet.</P>}
            </Panel>
            {d.admin && d.changes ? <Panel title="What the agents changed">{d.changes.length ? d.changes.map((c) => <Change key={c.id} c={c} reload={reload} />) : <P quiet>No changes yet.</P>}</Panel> : null}
          </View>);
      }}
    </OpsPage>
  );
}
