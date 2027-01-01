import { View } from 'react-native';
import { Columns, H2, P } from '../../../ui';
import { space } from '../../../theme';
import type { RouteProps } from '../../registry';
import { opsApi } from './native';
import { Line, OpsPage, Panel } from './parts';
import { day } from '../words';
import { slideLines, type Deck, type DeckUpdate } from './deck';

/** /staff/deck (Admin): the investor deck's slides, then the investor updates written from the release notes. */
export function StaffDeck({ path }: RouteProps) {
  const load = async () => { const r = await opsApi.deck(); return r.ok ? { ok: true as const, data: { deck: r.data.deck as Deck, updates: r.data.updates as DeckUpdate[] } } : r; };
  return (
    <OpsPage path={path.split('?')[0]!} title="Investor deck" load={load}>
      {({ deck, updates }) => (
        <Columns gap={space.m}>
          {deck.asOf ? <P quiet>{`As of ${day(deck.asOf)}`}</P> : null}
          {deck.slides.map((s, i) => (
            <Panel key={i}>
              <P quiet>{`${deck.business} | ${i + 1} of ${deck.slides.length}`}</P>
              <H2>{s.title}</H2>
              {slideLines(s, updates).map((l, k) => (l.sub ? <Line key={k} sub={l.sub}>{l.text}</Line> : <P key={k}>{l.text}</P>))}
              {s.note ? <P quiet>{`Notes: ${s.note}`}</P> : null}
            </Panel>))}
          <Panel title="Investor updates">
            <P quiet>Written from the release notes in docs/releases, newest first.</P>
            {updates.length === 0 ? <P quiet>No release notes yet.</P> : updates.map((u) => (
              <View key={u.id} style={{ gap: space.xs }}>
                <Line sub={u.summary}>{`${u.title}${u.date ? ` ${u.date}` : ''}`}</Line>
                {u.points.map((p, i) => <P key={i} quiet>{`- ${p}`}</P>)}
              </View>))}
          </Panel>
        </Columns>)}
    </OpsPage>
  );
}
