import { View } from 'react-native';
import { go } from '../../../nav';
import { Button, Card, Empty, Enter, H2, Note, P, Row } from '../../../ui';
import { space } from '../../../theme';
import type { AcademyHome } from '@almash/kit/learn';
import { StaffGate } from '../StaffGate';
import { ACADEMY_STATUS, bpsPct } from './sales';
import { salesApi } from './salesSession';
import { Page, Small, useCall } from './shared';

/** The academy: paths of short lessons, each section ending in a quiz. A passed section opens the next. */
export function StaffAcademy() {
  return <StaffGate path="/staff/academy">{() => <Home />}</StaffGate>;
}
function Home() {
  const { data: h, err, busy, reload } = useCall<AcademyHome>(salesApi.academy);
  const shown = h ? (h.paths.some((p) => p.mine) ? h.paths.filter((p) => p.mine) : h.paths) : [];
  return (
    <Page title="Academy" sub={h ? `Short lessons for your role, each section ending with a quiz. Pass a quiz with ${bpsPct(h.pass_bps)} or more to open the next section. You can retake a quiz as often as you like.` : undefined} busy={busy} onRefresh={reload} err={err} loaded={!!h}>
      {h?.gate && !h.admin ? <Note kind="warn">Finish your path to open the rest of the portal.</Note> : null}
      {h?.admin ? <Button kind="quiet" title="Academy setup" onPress={() => go('/staff/academy-setup')} /> : null}
      {h && shown.length === 0 ? <Empty title="No path yet" body="There is no path for your role yet. Lessons show here once they are written." /> : null}
      {shown.map((p, i) => (
        <Enter key={p.code} index={i}>
          <Card>
            <H2>{p.title}</H2>
            <Small>{p.sections.filter((s) => s.status === 'passed').length} of {p.sections.length} passed</Small>
            {p.blurb ? <P quiet>{p.blurb}</P> : null}
            {p.sections.length === 0 ? <P quiet>This path has no sections yet.</P> : p.sections.map((s) => (
              <View key={s.slug} style={{ gap: space.xs }}>
                <Row title={s.title} detail={`${s.lessons} lessons, ${s.questions} questions${s.best_bps != null ? `, best score ${bpsPct(s.best_bps)}` : ''}`} trailing={ACADEMY_STATUS[s.status]} onPress={s.status === 'locked' ? undefined : () => go(`/staff/academy/${s.slug}`)} />
              </View>))}
          </Card>
        </Enter>))}
    </Page>
  );
}

