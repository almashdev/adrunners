import { useState } from 'react';
import { View } from 'react-native';
import { Badge, Button, Field, Said, P, SwitchRow } from '../../../ui';
import { space } from '../../../theme';
import type { RouteProps } from '../../registry';
import { when } from '../words';
import { agentName, agentState, desksOf, SOURCE_WORDS, STATUS_WORDS, type AgentAsk, type AgentChange, type AgentItem, type AgentOverview, type AgentRole, type KnownLine } from './agents';
import { opsApi } from './native';
import { Line, OpsPage, Panel } from './parts';

/** Sends one action and shows the server's own words under the button that asked. */
function useAct(onDone: () => void) {
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<{ ok: boolean; m: string } | null>(null);
  const run = async (b: AgentAsk) => { setBusy(true); setSaid(null); const r = await opsApi.agentsAct(b); setBusy(false); setSaid(r.ok ? { ok: true, m: r.data.message } : { ok: false, m: r.error }); if (r.ok) onDone(); return r.ok; };
  return { busy, run, say: said ? <Said ok={said.ok}>{said.m}</Said> : null };
}

function Ask({ on, roles, reload }: { on: AgentRole[]; roles: AgentRole[]; reload: () => void }) {
  const [role, setRole] = useState(on[0]!.role);
  const [title, setTitle] = useState('');
  const [detail, setDetail] = useState('');
  const { busy, run, say } = useAct(reload);
  return (
    <Panel title="Ask an agent">
      {on.length > 1 ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>{on.map((r) => <Button key={r.role} kind={role === r.role ? 'primary' : 'quiet'} title={agentName(roles, r.role)} onPress={() => setRole(r.role)} />)}</View> : null}
      <Field label="What should it do" value={title} onChangeText={setTitle} maxLength={200} />
      <Field label="Details (optional)" value={detail} onChangeText={setDetail} maxLength={4000} multiline />
      <Button title="Ask" busy={busy} disabled={title.trim().length < 3} onPress={async () => { if (await run({ action: 'ask', role, title: title.trim(), detail: detail.trim() })) { setTitle(''); setDetail(''); } }} />
      {say}
    </Panel>
  );
}

function Note({ k, label, reload }: { k: AgentRole; label: string; reload: () => void }) {
  const [note, setNote] = useState(k.note ?? '');
  const { busy, run, say } = useAct(reload);
  return (
    <View style={{ gap: space.s }}>
      <Field label={label} value={note} onChangeText={setNote} maxLength={2000} multiline />
      <Button kind="quiet" title="Save" busy={busy} disabled={note === (k.note ?? '')} onPress={() => run({ action: 'note', role: k.role, note })} />
      {say}
    </View>
  );
}

function Known({ r, reload }: { r: KnownLine; reload: () => void }) {
  const { busy, run, say } = useAct(reload);
  const [yes, no] = r.status === 'waits' ? ['Use the new answer', 'Keep the one in use'] : r.status === 'off' ? ['Put it back', null] : r.asks ? ['Yes, the website too', 'No, take it away'] : [null, 'Take away'];
  return (
    <View style={{ gap: space.xs }}>
      <Line sub={`${r.topic}${r.status === 'active' ? r.website ? ', agents and website' : ', agents only' : ''}`}>{r.ask}</Line>
      <P>{r.answer}</P>
      {r.instead_of ? <P quiet>{`In use now: ${r.instead_of}`}</P> : null}
      {yes ? <Button kind="quiet" title={yes} busy={busy} onPress={() => run({ action: 'know_on', id: r.id })} /> : null}
      {no ? <Button kind="quiet" title={no} busy={busy} onPress={() => run({ action: 'know_off', id: r.id })} /> : null}
      {say}
    </View>
  );
}

/** What we tell advertisers: one list for every agent and the website. What waits for an Admin comes first, what was taken away last. */
function KnownList({ rows, reload }: { rows: KnownLine[]; reload: () => void }) {
  const [topic, setTopic] = useState(''), [ask, setAsk] = useState(''), [answer, setAnswer] = useState(''), [website, setWebsite] = useState(false);
  const { busy, run, say } = useAct(reload);
  const place = (r: KnownLine) => (r.status === 'waits' ? 0 : r.status === 'off' ? 3 : r.asks ? 1 : 2);
  return (
    <Panel title="What we tell advertisers">
      {rows.length ? [...rows].sort((a, b) => place(a) - place(b)).map((r) => <Known key={r.id} r={r} reload={reload} />) : <P quiet>Nothing yet. The agents add what your team answers.</P>}
      <Field label="Topic" value={topic} onChangeText={setTopic} maxLength={40} />
      <Field label="What an advertiser asks" value={ask} onChangeText={setAsk} maxLength={200} />
      <Field label="What we answer" value={answer} onChangeText={setAnswer} maxLength={500} multiline />
      <SwitchRow label="The website may say it too" value={website} onChange={setWebsite} />
      <Button title="Add" busy={busy} disabled={!topic.trim() || !ask.trim() || !answer.trim()} onPress={async () => { if (await run({ action: 'know_add', topic: topic.trim(), ask: ask.trim(), answer: answer.trim(), website })) { setTopic(''); setAsk(''); setAnswer(''); } }} />
      {say}
    </Panel>
  );
}

function RoleCard({ r, admin, reload }: { r: AgentRole; admin: boolean; reload: () => void }) {
  const desks = desksOf(r);
  const { busy, run, say } = useAct(reload);
  return (
    <Panel title={r.name ? `${r.name}, ${r.label}` : r.label}>
      <Badge kind={r.enabled && r.academy.trained ? 'ok' : 'accent'}>{agentState(r)}</Badge>
      <P quiet>{`Last 7 days: ${r.done_7d} done, ${r.handed_back_7d} given to a person, ${r.failed_7d} failed.${r.waiting !== null ? ` Waiting now: ${r.waiting}.` : ''}${r.preview_only ? ' It prepares changes and never makes them.' : ''}`}</P>
      {desks.length > 1 ? desks.map((k) => <P key={k.role} quiet>{`${k.label}: ${k.done_7d} done, ${k.handed_back_7d} given to a person.${k.waiting ? ` Waiting now: ${k.waiting}.` : ''}`}</P>) : null}
      {admin ? (
        <View style={{ gap: space.s }}>
          <Button kind="quiet" title={r.enabled ? 'Switch off' : 'Switch on'} busy={busy} disabled={!r.enabled && !(r.has_key && r.academy.trained)} onPress={() => run({ action: 'switch', role: r.role, on: !r.enabled })} />
          {desks.map((k) => <Note key={k.role} k={k} label={desks.length > 1 ? `Extra instructions, ${k.label}` : 'Extra instructions'} reload={reload} />)}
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

/** /staff/agents: five agents, each for one part of the work. Staff ask the agent of their own role; an Admin sees all their work and switches them (REQ-050). */
export function StaffAgents({ path }: RouteProps) {
  return (
    <OpsPage path={path.split('?')[0]!} title="Agents" load={opsApi.agents} sub="Agents answer and check ordinary work. A person decides everything else.">
      {(d: AgentOverview, reload) => {
        const on = d.roles.filter((r) => r.enabled).flatMap(desksOf);
        return (
          <View style={{ gap: space.m }}>
            {on.length ? <Ask on={on} roles={d.roles} reload={reload} /> : <P quiet>{`No agent is switched on. ${d.admin ? 'Switch one on below when it has passed its academy.' : 'An Admin switches them on.'}`}</P>}
            {d.roles.map((r) => <RoleCard key={r.role} r={r} admin={d.admin} reload={reload} />)}
            {d.knowledge ? <KnownList rows={d.knowledge.rows} reload={reload} /> : null}
            <Panel title={d.admin ? 'What the agents did' : 'Your requests, and what your agent gave to a person'}>
              {d.items.length ? d.items.map((i) => <Item key={i.id} i={i} label={agentName(d.roles, i.role)} admin={d.admin} reload={reload} />) : <P quiet>Nothing yet.</P>}
            </Panel>
            {d.admin && d.changes ? <Panel title="What the agents changed">{d.changes.length ? d.changes.map((c) => <Change key={c.id} c={c} reload={reload} />) : <P quiet>No changes yet.</P>}</Panel> : null}
          </View>);
      }}
    </OpsPage>
  );
}
