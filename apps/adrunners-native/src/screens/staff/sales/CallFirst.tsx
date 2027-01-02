import { CALL_TAPS } from '@almash/kit/leads';
import { useState } from 'react';
import { Linking, View } from 'react-native';
import { space } from '../../../theme';
import { Button, H3, Note, Pair } from '../../../ui';
import { ActButton } from '../ops/parts';
import { salesApi } from './salesSession';

/** What a lead still needs before the first email or quote (app.lead_call_first). `wait`: somebody else does it. */
export interface CallFirstState { lead: string; need: 'call' | 'take' | 'wait'; mine?: boolean; words: string }

/** Why the email and the quote wait, with the button that does the missing step. */
export function CallFirst({ s, onDone }: { s: CallFirstState; onDone: () => void }) {
  const [said, setSaid] = useState<string | null>(null);
  async function call() {
    setSaid(null);
    const r = await salesApi.call('lead', s.lead);
    if (r.ok) Linking.openURL(r.data.url).catch(() => setSaid('The phone did not open. Try again.')); else setSaid(r.error);
  }
  return (
    <View style={{ gap: space.s }}>
      <Note kind="warn">{s.words}</Note>
      {s.need === 'wait' ? null : s.need === 'call' && s.mine ? <Button icon="phone" title="Call" onPress={call} /> : <ActButton label="Take it" name="lead_take" kind="primary" p={{ id: s.lead }} onDone={onDone} />}
      {s.need === 'call' ? <>
        <H3>How did the call go?</H3>
        <Pair>{CALL_TAPS.map((t) => <ActButton key={t.key} label={t.label} name="lead_outcome" p={{ id: s.lead, result: t.result, again: t.again, lost_why: t.lost_why }} onDone={onDone} />)}
        <ActButton label="They asked us not to call" name="lead_no_call" p={{ id: s.lead, on: true }} onDone={onDone} /></Pair>
      </> : null}
      {said ? <Note kind="bad">{said}</Note> : null}
    </View>
  );
}
