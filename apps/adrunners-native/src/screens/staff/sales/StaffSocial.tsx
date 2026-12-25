import { useState } from 'react';
import { Linking, View } from 'react-native';
import { ACTION_WORDS, SOCIAL_EMPTY, SOCIAL_INTRO, channelName, formatName, monthName, planSummary, postActions, type SocialPlan, type SocialPost } from '@almash/kit/social/model';
import { ADDRESS_SOON } from '../../../brand';
import { Button, Card, Empty, Enter, H2, Note, P, Picks } from '../../../ui';
import { StaffBadge } from '../StaffBadge';
import { StaffForm } from '../StaffForm';
import { StaffGate } from '../StaffGate';
import { day } from '../words';
import { nextMonthFirst } from './sales';
import { ActButton, Page, Small, useRead } from './shared';

/** The monthly content plan per channel (almash REQ-008), words and rules from the kit (REQ-078, kit social/model), as the
 * site's /staff/social. Nothing is marked posted until a person has approved it; the database refuses it. */
export function StaffSocial() {
  return <StaffGate path="/staff/social">{() => <Body />}</StaffGate>;
}
function Body() {
  const [month, setMonth] = useState<string | null>(null);
  const [rejecting, setRejecting] = useState<string | null>(null);
  const { data: v, err, busy, reload } = useRead<Omit<SocialPlan, 'rows'> & { address: string | null; rows: Array<SocialPost & { note: string | null }> }>('social', month ? { month } : {}, ['alerts']);
  const drafts = v?.rows.filter((r) => r.status === 'draft') ?? [];
  const held = !!v && !v.address;   // no web address of our own yet: the database refuses approve and posted
  return (
    <Page title="Content calendar" sub={SOCIAL_INTRO} busy={busy} onRefresh={reload} err={err} loaded={!!v}>
      {v ? (
        <>
          <Picks label="Month" value={v.month} onChange={setMonth} options={v.months.map((m) => ({ id: m, label: monthName(m) }))} />
          <ActButton label="Write next month's plan" name="social_act" p={{ what: 'plan', month: nextMonthFirst(new Date()) }} onDone={reload} />
          <H2>{monthName(v.month)}</H2>
          <Small>{planSummary(v)}</Small>
          {held ? <Note kind="warn">{`${ADDRESS_SOON} Until then posts wait here and are not approved. You can still edit them.`}</Note> : null}
          {drafts.length > 1 && !held ? <ActButton label={`Approve all ${drafts.length} drafts`} name="social_act" kind="primary" p={{ what: 'approve_all', id: drafts[0]!.id }} onDone={reload} /> : null}
          {v.rows.length === 0 ? <Empty title={SOCIAL_EMPTY} /> : null}
          {v.rows.map((p, i) => {
            const acts = postActions(p.status).filter((a) => !held || (a !== 'approve' && a !== 'posted'));
            return (
              <Enter key={p.id} index={i}>
                <Card>
                  <H2>{`${day(p.day)} at ${p.time}`}</H2>
                  <Small>{channelName(p.channel)}, {formatName(p.format)}, {p.pillar}</Small>
                  <View style={{ flexDirection: 'row' }}><StaffBadge status={p.status} /></View>
                  {acts.includes('save') ? <StaffForm action="social_act" send={ACTION_WORDS.save} extra={{ what: 'save', id: p.id }} initial={{ caption: p.caption }} fields={[{ name: 'caption', label: 'Caption', kind: 'textarea', required: true, max: 2200 }]} onDone={reload} /> : <P>{p.caption}</P>}
                  {p.note ? <P quiet>Rejected: {p.note}</P> : null}
                  {p.by ? <Small>By {p.by}</Small> : null}
                  {acts.includes('approve') ? <ActButton label={ACTION_WORDS.approve} name="social_act" kind="primary" p={{ what: 'approve', id: p.id }} onDone={reload} /> : null}
                  {acts.includes('regenerate') ? <ActButton label={ACTION_WORDS.regenerate} name="social_act" p={{ what: 'regenerate', id: p.id }} onDone={reload} /> : null}
                  {acts.includes('posted') ? <StaffForm action="social_act" send={ACTION_WORDS.posted} extra={{ what: 'posted', id: p.id }} fields={[{ name: 'url', label: 'Link to the post (optional)', max: 300 }]} onDone={reload} /> : null}
                  {acts.includes('reject') ? (rejecting === p.id
                    ? <StaffForm action="social_act" send={ACTION_WORDS.reject} extra={{ what: 'reject', id: p.id }} fields={[{ name: 'note', label: 'Why', required: true, max: 300 }]} onDone={() => { setRejecting(null); reload(); }} />
                    : <Button kind="quiet" title={ACTION_WORDS.reject} onPress={() => setRejecting(p.id)} />) : null}
                  {p.posted_url ? <Button kind="quiet" title={`See the ${channelName(p.channel)} post`} onPress={() => { void Linking.openURL(p.posted_url!); }} /> : null}
                </Card>
              </Enter>);
          })}
        </>) : null}
    </Page>
  );
}
