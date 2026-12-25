import { View } from 'react-native';
import { go } from '../../../nav';
import { Button, P } from '../../../ui';
import { space } from '../../../theme';
import { StaffGate } from '../StaffGate';
import { when } from '../words';
import { COVERAGE, num, pct, pos } from './sales';
import { ActButton, Fact, Page, Panel, Small, useRead } from './shared';

interface Seo { link: { status: string; account_email: string | null; property: string | null; last_sync_at: string | null; last_error: string | null; window_start: string | null; window_end: string | null
    clicks: number; impressions: number; ctr: number | null; position: number | null; sitemap_at: string | null; sitemap_error: string | null; inspected_last: number }
  vault: boolean
  pages: Array<{ path: string; clicks: number; impressions: number; ctr: number | null; position: number | null }>
  queries: Array<{ query: string; page: string; clicks: number; impressions: number; position: number | null }>
  coverage: Record<string, number>; not_indexed: Array<{ path: string; state: string; inspected_at: string }>
  rewrite: Array<{ path: string; reason: string; impressions: number; position: number | null; queries: Array<{ query: string }> }>
  indexable: number; search_pages: { terms_on: number; terms_all: number }
  indexnow: { on: boolean; sent: number; runs: Array<{ at: string; urls: number; ok: boolean; status: number | null; note: string | null }> } }

/** SEO for staff: Search Console figures, index coverage, IndexNow and the pages worth writing again. Every role reads it; an Admin disconnects Google. */
export function StaffSeo() {
  return <StaffGate path="/staff/seo">{(me) => <Body admin={me.role === 'admin'} />}</StaffGate>;
}
function Body({ admin }: { admin: boolean }) {
  const { data: s, err, busy, reload } = useRead<Seo>('seo', {}, ['seo']);
  const connected = s?.link.status === 'connected';
  return (
    <Page title="SEO" sub={s ? `${s.indexable} pages are open to search engines. ${s.search_pages.terms_on} of ${s.search_pages.terms_all} search services are switched on.` : undefined} busy={busy} onRefresh={reload} err={err} loaded={!!s}>
      {s ? (
        <>
          <Button kind="quiet" title="Places behind the search pages" onPress={() => go('/staff/places')} />
          <Panel title="Google Search Console">
            {connected ? (
              <>
                <Fact k="Clicks" v={num(s.link.clicks)} /><Fact k="Shown" v={num(s.link.impressions)} /><Fact k="Click rate" v={pct(s.link.ctr) || '0'} /><Fact k="Average position" v={pos(s.link.position) || '0'} />
                <P quiet>{s.link.property ?? 'Property not picked yet'}, connected as {s.link.account_email ?? 'a Google account'}. {s.link.last_sync_at ? `Last read ${when(s.link.last_sync_at)}, for ${s.link.window_start} to ${s.link.window_end}.` : 'Not read yet: the first read happens within an hour.'} {s.link.sitemap_at ? `Sitemap sent ${when(s.link.sitemap_at).replace(/\.$/, '')}.` : ''}</P>
                {s.link.last_error ? <P>{s.link.last_error}</P> : null}
                {admin ? <ActButton label="Disconnect Google" name="gsc_disconnect" p={{}} onDone={reload} /> : null}
              </>
            ) : (
              <>
                <P quiet>{s.link.status === 'error' ? 'Google no longer accepts the connection. Connect again.' : 'Not connected. Once connected, the site reads clicks, searches and index coverage once a day and sends the sitemap.'}</P>
                {s.link.last_error ? <P>{s.link.last_error}</P> : null}
                <P quiet>{admin ? 'Connecting Google is a sign-in on Google\'s own page. Start it from the AdRunners website in a browser; the figures then show here.' : 'An Admin connects Google.'}</P>
              </>)}
          </Panel>
          <Panel title="Index coverage">
            {Object.keys(s.coverage).length === 0 ? <P quiet>No page inspected yet. A few pages are inspected each day once Google is connected.</P> : Object.entries(s.coverage).map(([b, n]) => <Fact key={b} k={COVERAGE[b] ?? b} v={n} />)}
            {s.not_indexed.map((p) => <View key={p.path} style={{ paddingVertical: space.xs }}><P>{p.path}</P><Small>{p.state}, checked {when(p.inspected_at)}</Small></View>)}
          </Panel>
          <Panel title="IndexNow">
            <P quiet>{s.indexnow.on ? 'On.' : 'Off in Settings.'} {s.indexnow.sent} pages sent so far. New and changed pages of the sitemap are sent within the hour. Bing and the other IndexNow search engines read them.</P>
            {s.indexnow.runs.map((r, i) => <Fact key={i} k={when(r.at)} v={`${r.urls} pages, ${r.ok ? 'Taken' : `Not taken${r.note ? `: ${r.note}` : ''}`}`} />)}
          </Panel>
          <Panel title="Top pages">
            {s.pages.length === 0 ? <P quiet>No figures yet.</P> : s.pages.map((p) => <Fact key={p.path} k={p.path} v={`${p.clicks} clicks, ${p.impressions} shown, ${pct(p.ctr)}, position ${pos(p.position)}`} />)}
          </Panel>
          <Panel title="Top searches">
            {s.queries.length === 0 ? <P quiet>No figures yet.</P> : s.queries.map((p, i) => <Fact key={i} k={p.query} v={`${p.page}, ${p.clicks} clicks, ${p.impressions} shown, position ${pos(p.position)}`} />)}
          </Panel>
          <Panel title="Pages worth writing again">
            {s.rewrite.length === 0 ? <P quiet>None right now. A page lands here when it ranks at position 8 to 20, or is shown often and rarely clicked.</P> : s.rewrite.map((p) => <Fact key={p.path} k={p.path} v={`${p.reason === 'position' ? 'Close to page one' : 'Shown, rarely clicked'}, ${p.impressions} shown, position ${pos(p.position)}. ${p.queries.map((x) => x.query).join(', ')}`} />)}
          </Panel>
        </>) : null}
    </Page>
  );
}
