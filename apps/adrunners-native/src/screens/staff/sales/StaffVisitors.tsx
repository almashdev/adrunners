import { Card, Empty, Enter, H2 } from '../../../ui';
import { StaffGate } from '../StaffGate';
import { when } from '../words';
import { HOT } from './sales';
import { Fact, Page, useRead } from './shared';

interface Visitor { visitor: string; last_at: string; pages: number; last_path: string; kinds: string[]; referrer: string | null }

/** The last 24 hours, from the site's own beacon. No cookies and no addresses: a visitor is a code that changes every day. */
export function StaffVisitors() {
  return <StaffGate path="/staff/visitors">{() => <Body />}</StaffGate>;
}
function Body() {
  const { data, err, busy, reload } = useRead<Visitor[]>('visitors', {}, ['visitors']);
  return (
    <Page title="Visitors" sub="The last 24 hours, from the site's own beacon. No cookies and no addresses: a visitor is a code that changes every day." busy={busy} onRefresh={reload} err={err} loaded={!!data}>
      {data && data.length === 0 ? <Empty title="No visits in the last 24 hours." /> : (data ?? []).map((v, i) => (
        <Enter key={v.visitor} index={i}>
          <Card>
            <H2>{v.visitor}</H2>
            <Fact k="Last seen" v={when(v.last_at)} /><Fact k="Pages" v={v.pages} /><Fact k="Last page" v={v.last_path} />
            <Fact k="Signals" v={v.kinds.filter((k) => HOT.has(k)).map((k) => k.replace('_', ' ')).join(', ')} />
            <Fact k="Came from" v={v.referrer ? v.referrer.replace(/^https?:\/\//, '').split('/')[0] : 'Direct'} />
          </Card>
        </Enter>))}
    </Page>
  );
}
