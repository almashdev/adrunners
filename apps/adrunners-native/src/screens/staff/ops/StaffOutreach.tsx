import { useCallback, useState } from 'react';
import { Text, View } from 'react-native';
import { stop } from '@almash/kit/time';
import { go } from '../../../nav';
import { Badge, Button, Fold, P, useTheme, type Kind } from '../../../ui';
import { space, type } from '../../../theme';
import type { RouteProps } from '../../registry';
import { queryOf } from '../sales/sales';
import { staffApi } from '../session';
import { phoneShown, when } from '../words';
import { messageLine, nextStates, PROSPECT_KIND, PROSPECT_STATUS, sendingLine, type Outreach, type Prospect } from './outreach';
import { ActButton, ActForm, Line, OpsPage, Panel, Pick, Rows } from './parts';
import { opts } from './util';

const TABS: Array<{ id: string; label: string; has: (p: Prospect) => boolean }> = [
  { id: 'open', label: 'To do', has: (p) => p.status === 'to_contact' || p.status === 'replied' }, { id: 'contacted', label: 'Contacted', has: (p) => p.status === 'contacted' },
  { id: 'joined', label: 'Joined', has: (p) => p.status === 'joined' }, { id: 'closed', label: 'Closed', has: (p) => p.status === 'not_interested' || p.status === 'do_not_contact' }];
const TONE: Record<string, Kind> = { to_contact: 'warn', contacted: 'accent', replied: 'ok', joined: 'ok', do_not_contact: 'bad' };

/** /staff/outreach: people and companies who could deliver, and businesses that could refer others. An Admin approves the words and switches sending on. */
export function StaffOutreach({ path }: RouteProps) {
  const load = useCallback(() => staffApi.read<Outreach>('outreach'), []);
  return (
    <OpsPage path="/staff/outreach" title="Outreach" sub="People who could deliver for us, and businesses that could send others." topics={['outreach']} load={load}
      head={(d) => ({ tiles: d.rows.length ? [{ label: 'To contact', value: d.rows.filter((r) => r.status === 'to_contact').length }, { label: 'Replied', value: d.rows.filter((r) => r.status === 'replied').length }, { label: 'Joined', value: d.rows.filter((r) => r.status === 'joined').length }] : [] })}>
      {(d, reload, me) => <Body d={d} reload={reload} admin={me.role === 'admin'} id={queryOf(path).id} />}
    </OpsPage>
  );
}
function Body({ d, reload, admin, id }: { d: Outreach; reload: () => void; admin: boolean; id?: string }) {
  const asked = d.rows.find((r) => r.id === id);
  const [tab, setTab] = useState(TABS.find((t) => asked && t.has(asked))?.id ?? 'open');
  const rows = d.rows.filter(TABS.find((t) => t.id === tab)!.has).sort((a, b) => Number(b.id === id) - Number(a.id === id));
  const waiting = Object.keys(PROSPECT_KIND).map((k) => ({ k, n: d.rows.filter((r) => r.kind === k && r.status === 'to_contact' && r.email && !r.approved_at).length })).filter((x) => x.n > 0);
  return (
    <View style={{ gap: space.m }}>
      <Panel title="Sending">
        <P>{sendingLine(d)}</P>
        <P quiet>Each person gets one message and one short reminder at most. Every email has a link to stop, and our stop lists count.</P>
        {admin ? <ActButton label={d.on ? 'Switch sending off' : 'Switch sending on'} name="setting_set" p={{ key: 'recruit_mail_on', _kind: 'boolean', value: String(!d.on) }} confirm={d.on ? 'Nothing more leaves until you switch it on again.' : 'Approved messages start to leave, a few each weekday.'} onDone={reload} /> : null}
        {admin ? waiting.map(({ k, n }) => <ActButton key={k} label={`Approve ${n} with our words: ${PROSPECT_KIND[k]!.toLowerCase()}`} name="outreach_act" p={{ what: 'approve_all', kind: k }} confirm="Each one gets our message with their own name. Open one first to read it." onDone={reload} />) : null}
      </Panel>
      <ActForm title="Add to the list" action="outreach_add" initial={{ kind: 'person' }} onDone={reload} fields={[
        { name: 'kind', label: 'Who they are', kind: 'select', options: opts(PROSPECT_KIND), required: true }, { name: 'list', label: 'One on each line: name, email, phone, area', kind: 'textarea', required: true, hint: 'Delivery Co, hello@example.test, 905 555 0100, Oakville' },
        { name: 'source', label: 'Where the address is published', required: true, max: 300, hint: 'The contact page of their website' }, { name: 'published', label: 'They publish it for business contact, with no note that says no offers, and we write about their work', kind: 'switch' },
        { name: 'note', label: 'Note (optional)', max: 1000 }]} />
      <Pick label="Outreach lists" items={TABS.map((t) => ({ id: t.id, label: `${t.label} (${d.rows.filter(t.has).length})` }))} on={tab} onPick={setTab} />
      <Rows rows={rows} empty={d.rows.length ? 'Nobody here.' : 'Nobody yet. Add the first ones here.'} render={(r) => <Row key={r.id} r={r} d={d} admin={admin} open={r.id === id} reload={reload} />} />
    </View>
  );
}
function Row({ r, d, admin, open, reload }: { r: Prospect; d: Outreach; admin: boolean; open: boolean; reload: () => void }) {
  const { c } = useTheme();
  const line = messageLine(r, d, when), first = r.status === 'to_contact' && !r.sent_at, mail = first && !!r.email && !r.stopped;
  return (
    <Panel title={r.name}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}><Badge kind={TONE[r.status] ?? 'quiet'}>{PROSPECT_STATUS[r.status] ?? r.status}</Badge><Badge kind="quiet">{PROSPECT_KIND[r.kind]}</Badge></View>
      <Line sub={`Address from: ${stop(r.source)} Added ${stop(`${when(r.created_at)}${r.added_by ? ` by ${r.added_by}` : ''}`)}${r.note ? ` ${r.note}` : ''}`}>{[r.email, phoneShown(r.phone), r.area].filter(Boolean).join('\n')}</Line>
      {line ? <P>{line}</P> : null}
      {r.status === 'replied' ? <><P>{`They answered ${stop(when(r.replied_at))}`}</P><Button title="Open the inbox" onPress={() => go(r.lead_id ? `/staff/inbox?c=lead:${r.lead_id}` : '/staff/inbox')} /></> : null}
      {mail && admin ? (
        <>
          <ActForm title={r.approved_at ? 'The approved message' : 'The message'} send={r.approved_at ? 'Save and approve again' : 'Approve this message'} action="outreach_act" extra={{ id: r.id, what: 'approve' }} initial={r.message} open={open} onDone={reload}
            fields={[{ name: 'subject', label: 'Subject', required: true, max: 150 }, { name: 'body', label: 'Message', kind: 'textarea', required: true, max: 3000 }]} />
          {r.approved_at ? <ActButton label="Take the approval back" name="outreach_act" p={{ id: r.id, what: 'hold' }} onDone={reload} /> : null}
        </>) : mail || r.sent_at ? <Fold title={r.sent_at ? 'What we wrote' : 'The message'} open={open && mail}><Text selectable style={{ color: c.text, fontSize: type.body, lineHeight: 22 }}>{`${r.message.subject}\n\n${r.message.body}`}</Text></Fold> : null}
      {nextStates(r).length || first ? (
        <Fold title="Set what came of it">
          {nextStates(r).map((s) => <ActButton key={s} label={s === 'contacted' ? 'I called them' : PROSPECT_STATUS[s]!} name="outreach_act" p={{ id: r.id, what: s }} confirm={s === 'do_not_contact' ? 'We never write to them again. This stays.' : undefined} onDone={reload} />)}
          {first ? <ActButton label="Take off the list" name="outreach_act" p={{ id: r.id, what: 'remove' }} confirm="They leave the list." onDone={reload} /> : null}
        </Fold>) : null}
    </Panel>
  );
}
