import { useState } from 'react';
import { View } from 'react-native';
import { Button, Card, Empty, Enter, H2, P } from '../../../ui';
import { space } from '../../../theme';
import { StaffBadge } from '../StaffBadge';
import { StaffForm } from '../StaffForm';
import { StaffGate } from '../StaffGate';
import { day } from '../words';
import { CHANNEL, monthLabel, nextMonthFirst, postButtons } from './sales';
import { ActButton, Page, Small, useRead } from './shared';

interface Post { id: string; channel: string; day: string; pillar: string; caption: string; status: string; note: string | null; by: string | null }
interface View2 { month: string; months: string[]; rows: Post[] }

/** The monthly content plan per channel. Nothing is marked posted until a person has approved it; the database refuses it. */
export function StaffSocial() {
  return <StaffGate path="/staff/social">{() => <Body />}</StaffGate>;
}
function Body() {
  const [month, setMonth] = useState<string | null>(null);
  const [rejecting, setRejecting] = useState<string | null>(null);
  const { data: v, err, busy, reload } = useRead<View2>('social', month ? { month } : {}, ['alerts']);
  const waiting = v?.rows.filter((r) => r.status === 'draft').length ?? 0;
  return (
    <Page title="Content calendar" sub="A plan is written on the 20th for the next month, per channel. Approve each post (edit the words first if you like), post it yourself, then mark it posted. Nothing is marked posted unapproved."
      busy={busy} onRefresh={reload} err={err} loaded={!!v}>
      {v ? (
        <>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
            {v.months.map((m) => <Button key={m} kind={m === v.month ? 'primary' : 'quiet'} title={monthLabel(m)} onPress={() => setMonth(m)} />)}
          </View>
          <ActButton label="Write next month's plan" name="social_act" p={{ what: 'plan', month: nextMonthFirst(new Date()) }} onDone={reload} />
          {v.rows.length === 0 ? <Empty title="No plan for this month yet." body="Press the button to write one." /> : <H2>{`${waiting} waiting for approval`}</H2>}
          {v.rows.map((p, i) => {
            const b = postButtons(p.status);
            return (
              <Enter key={p.id} index={i}>
                <Card>
                  <H2>{day(p.day)}</H2>
                  <Small>{CHANNEL[p.channel] ?? p.channel}, {p.pillar}</Small>
                  <View style={{ flexDirection: 'row' }}><StaffBadge status={p.status} /></View>
                  {b.approve ? <StaffForm action="social_act" send="Approve" extra={{ what: 'approve', id: p.id }} initial={{ caption: p.caption }} fields={[{ name: 'caption', label: 'Caption', kind: 'textarea', max: 2200 }]} onDone={reload} /> : <P>{p.caption}</P>}
                  {p.note ? <P quiet>Rejected: {p.note}</P> : null}
                  {p.by ? <Small>By {p.by}</Small> : null}
                  {b.posted ? <ActButton label="Mark as posted" name="social_act" kind="primary" p={{ what: 'posted', id: p.id }} onDone={reload} /> : null}
                  {b.reject ? (rejecting === p.id
                    ? <StaffForm action="social_act" send="Reject" extra={{ what: 'reject', id: p.id }} fields={[{ name: 'note', label: 'Why', max: 300 }]} onDone={() => { setRejecting(null); reload(); }} />
                    : <Button kind="quiet" title="Reject" onPress={() => setRejecting(p.id)} />) : null}
                </Card>
              </Enter>);
          })}
        </>) : null}
    </Page>
  );
}
