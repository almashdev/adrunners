import { useCallback } from 'react';
import { LiveMap } from '@almash/kit/native-app/LiveMap';
import { Card, Empty, Enter, H2 } from '../../../ui';
import { go } from '../../../nav';
import { API_BASE } from '../../../session';
import { StaffGate } from '../StaffGate';
import { when } from '../words';
import { HOT } from './sales';
import { salesApi } from './salesSession';
import { Fact, Page, useCall, useRead } from './shared';

interface Visitor { visitor: string; last_at: string; pages: number; last_path: string; kinds: string[]; referrer: string | null }

/** The live map, then the last 24 hours from the site's own beacon, as the website's Visitors page. */
export function StaffVisitors() {
  return <StaffGate path="/staff/visitors">{() => <Body />}</StaffGate>;
}
function Body() {
  const { data, err, busy, reload } = useRead<Visitor[]>('visitors', {}, ['visitors']);
  const map = useCall(() => salesApi.liveMap());
  // the map keeps itself new: the whole of it every 30 seconds, who is on the site now every 5
  const ask = useCallback(async (q: string) => { const r = await salesApi.liveMap(q); return r.ok ? { status: 200, body: r.data } : { status: r.code === 'auth' ? 401 : 503, body: { error: r.error } }; }, []);
  return (
    <Page title="Visitors" sub="Who is on the site now, and the leads and slot requests of the last 7 days." busy={busy} onRefresh={() => { reload(); map.reload(); }} err={err} loaded={!!data}>
      {map.data ? <LiveMap site={API_BASE.replace(/\/api\/m\/v1$/, '')} data={map.data} ask={ask} area="Ontario" words={{ lead: 'Lead', order: 'Slot request' }} onOpen={go} /> : null}
      <H2>The last 24 hours</H2>
      {data && data.length === 0 ? <Empty title="No visits in the last 24 hours." body="A visitor is a code that changes every day. No cookies and no addresses." /> : (data ?? []).map((v, i) => (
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
