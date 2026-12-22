import { CHANNEL_LABEL, pageName } from '@almash/kit/lens/model';
import { P } from '../../../ui';
import type { RouteProps } from '../../registry';
import type { LensOverview } from './api';
import { opsApi } from './native';
import { OpsPage, Panel } from './parts';

/** /staff/lens (Admin only): REQ-112, the last 7 days of Lens. Replays, heat maps and the Watch page stay on the website. */
export function StaffLens({ path }: RouteProps) {
  return (
    <OpsPage path={path.split('?')[0]!} title="Lens" load={opsApi.lens} sub="Where people click and get stuck on the public pages. Replays are on the website.">
      {(d: LensOverview) => (<>
        <Panel title="Last 7 days">
          <P>{`${d.totals.views} page views in ${d.totals.sessions} visits, read ${d.totals.avg_depth}% on average`}</P>
          <P>{`${d.totals.rage} rage clicks, ${d.totals.dead} dead clicks`}</P>
        </Panel>
        <Panel title="Pages where people get stuck">
          {d.pages.length === 0 ? <P quiet>No page has a stuck click yet.</P> : d.pages.map((x) => (<P key={pageName(x)}>{`${pageName(x)}: ${x.rage} rage, ${x.dead} dead, ${x.views} views`}</P>))}
        </Panel>
        <Panel title="Where visits came from">
          {d.channels.length === 0 ? <P quiet>No visits kept yet.</P> : d.channels.map((c) => (<P key={c.channel}>{`${CHANNEL_LABEL[c.channel] ?? c.channel}: ${c.sessions} visits`}</P>))}
        </Panel>
      </>)}
    </OpsPage>
  );
}
