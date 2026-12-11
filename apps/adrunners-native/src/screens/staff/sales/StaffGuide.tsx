import { useState } from 'react';
import { View } from 'react-native';
import { Button, Card, Empty, H2, P } from '../../../ui';
import { space } from '../../../theme';
import type { RouteProps } from '../../registry';
import { StaffGate } from '../StaffGate';
import { GuideHtml } from './GuideHtml';
import type { GuideRead } from '@almash/kit/learn';
import { queryOf } from './sales';
import { salesApi } from './salesSession';
import { Page, useCall } from './shared';

/** The guide for your portal: contents, then every section. More than one portal shows as tabs. */
export function StaffGuide({ path }: RouteProps) {
  return <StaffGate path="/staff/guide">{() => <Body portal={queryOf(path).portal} />}</StaffGate>;
}
function Body({ portal }: { portal?: string }) {
  const { data, err, busy, reload } = useCall<GuideRead[]>(salesApi.guide);
  const [pick, setPick] = useState<string | undefined>(portal);
  const g = data?.find((x) => x.portal === pick) ?? data?.[0];
  return (
    <Page title={g?.title ?? 'Guide'} sub={g?.blurb || undefined} busy={busy} onRefresh={reload} err={err} loaded={!!data}>
      {data && !g ? <Empty title="Guide" body="The guide for your portal is being written. It shows here once it is ready." /> : null}
      {data && data.length > 1 ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>{data.map((x) => <Button key={x.portal} kind={x.portal === g?.portal ? 'primary' : 'quiet'} title={x.title} onPress={() => setPick(x.portal)} />)}</View> : null}
      {g && g.sections.length === 0 ? <P quiet>This guide has no sections yet.</P> : null}
      {g?.sections.map((s) => (
        <Card key={s.slug}>
          <H2>{s.title}</H2>
          {s.blurb ? <P quiet>{s.blurb}</P> : null}
          <GuideHtml html={s.html} />
        </Card>))}
    </Page>
  );
}
