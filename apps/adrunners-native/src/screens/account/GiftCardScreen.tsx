import { View } from 'react-native';
import { longDate, money } from '../../api';
import { go } from '../../nav';
import { Button, Columns, Empty, H1, Note, P } from '../../ui';
import type { RouteProps } from '../registry';
import { acct, KV, Loading, Page, Section, useLoad } from './controls';
import { PaySide } from './SideParts';

/** /gift-cards/[token]: the buyer's page of one card. */
export function GiftCardScreen({ params }: RouteProps) {
  const token = params.token ?? '';
  const v = useLoad(() => acct.gift(token), [token]);
  const g = v.data;
  if (!g) return <Page>{v.error ? <><Empty title={v.missing ? 'That page was not found' : 'Something went wrong'} body={v.error} />{v.missing ? <Button title="AdRunners home page" onPress={() => go('/')} /> : <Button title="Try again" onPress={v.load} />}</> : <Loading />}</Page>;
  return (
    <Page reload={v.load} busy={v.busy}>
      <H1>{`Gift card ${g.number}`}</H1>
      <P quiet>{g.line}</P>
      <Columns>
        {g.status === 'waiting' ? (
          <Section title={`${money(g.owed_cents)} to pay`}>
            {g.told ? <Note kind={g.told.waiting ? 'ok' : 'warn'}>{g.told.message}</Note> : null}
            {g.told?.waiting ? null : <PaySide kind="gift-cards" token={token} title={`Pay ${money(g.owed_cents)}`} onDone={v.load} />}
          </Section>
        ) : (
          <Section title="The card"><View><KV k="Left on it" v={money(g.balance_cents)} strong /><KV k="Bought for" v={money(g.amount_cents)} />{g.code ? <KV k="Code" v={g.code} /> : null}</View>
            {g.status === 'active' ? <><P>Type the code on the payment page of a slot. It pays all of it or a part, and the rest stays on the card. It does not expire.</P><Button kind="quiet" title="Request a slot" onPress={() => go('/request')} /></> : null}</Section>)}
        {g.to_name || g.message ? <Section title={`For ${g.to_name ?? g.to_email ?? ''}`}>{g.message ? <P>{g.message}</P> : <P quiet>No message.</P>}</Section> : null}
        {g.moves.length ? <Section title="What happened"><View>{g.moves.map((m, n) => <KV key={n} k={`${m.what}, ${longDate(m.at)}`} v={money(m.cents)} />)}</View></Section> : null}
      </Columns>
    </Page>
  );
}
