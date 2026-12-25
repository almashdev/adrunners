import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { go } from '../../../nav';
import { Button, Note, P, Photo, Picks, success, useTheme } from '../../../ui';
import { BRAND } from '../../../brand';
import { radius, space, type } from '../../../theme';
import type { AttemptResult, Scene, StudySection, Visual } from '@almash/kit/learn';
import type { RouteProps } from '../../registry';
import { StaffBadge } from '../StaffBadge';
import { StaffGate } from '../StaffGate';
import { ACADEMY_STATUS, bpsPct } from './sales';
import { salesApi } from './salesSession';
import { Page, Panel, Small, useCall } from './shared';

/** One section: its lessons (with pictures), "Mark as read", and the quiz. */
export function StaffAcademySection({ params }: RouteProps) {
  return <StaffGate path={`/staff/academy/${params.slug}`}>{() => <Section slug={params.slug ?? ''} />}</StaffGate>;
}
function Section({ slug }: { slug: string }) {
  const { c } = useTheme();
  const { data: s, err, busy, reload } = useCall<StudySection>(() => salesApi.section(slug), [], slug);
  const [pick, setPick] = useState<number[]>([]);
  const [res, setRes] = useState<AttemptResult | null>(null);
  const [said, setSaid] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  useEffect(() => { if (s) setPick(s.questions.map(() => -1)); }, [s?.slug, s?.questions.length]);
  async function send() {
    if (!s) return;
    if (pick.some((x) => x < 0)) { setSaid('Answer every question, then send your answers.'); return; }
    setSending(true); setSaid(null);
    const r = await salesApi.quiz(s.slug, pick);
    setSending(false);
    if (r.ok) { setRes(r.data); if (r.data.passed) success(); reload(); } else setSaid(r.error);
  }
  async function seen(id: string) { const r = await salesApi.seen(id); if (r.ok) reload(); else setSaid(r.error); }
  const last = res ? { correct: res.correct, total: res.total, score_bps: res.score_bps, passed: res.passed, results: res.results } : s?.last ?? null;
  return (
    <Page title={s?.title ?? 'Academy'} sub={s?.blurb || undefined} busy={busy} onRefresh={reload} err={err} loaded={!!s}>
      {s ? (
        <>
          <View style={{ flexDirection: 'row', gap: space.s, alignItems: 'center' }}><StaffBadge status={s.status === 'passed' ? 'done' : s.status === 'locked' ? 'cancelled' : 'planned'} /><Small>{ACADEMY_STATUS[s.status]}</Small></View>
          <Button kind="quiet" title="All of the academy" onPress={() => go('/staff/academy')} />
          {s.lessons.map((l, i) => (
            <Panel key={l.id} title={`Lesson ${i + 1}: ${l.title}${l.seen ? ' (Read)' : ''}`}>
              {l.scenes.map((sc, j) => <SceneView key={j} sc={sc} />)}
              {l.seen ? null : <Button kind="quiet" title="Mark as read" onPress={() => seen(l.id)} />}
            </Panel>))}
          <Panel title="Quiz">
            {last ? <Note kind={last.passed ? 'ok' : 'bad'}>Your last try: {last.correct} of {last.total} right ({bpsPct(last.score_bps)}). {last.passed ? 'Passed.' : `The pass mark is ${bpsPct(s.pass_bps)}: read the lessons again and retake the quiz.`}</Note>
              : <P quiet>Answer every question. The pass mark is {bpsPct(s.pass_bps)}.</P>}
            {s.questions.length === 0 ? <P quiet>This section has no quiz yet.</P> : (
              <>
                {s.questions.map((q, i) => {
                  const r = last?.results?.[i];
                  return (
                    <View key={q.id} style={{ gap: space.s }}>
                      <Text style={{ color: c.text, fontSize: type.body, lineHeight: 22, fontWeight: '700' }}>{i + 1}. {q.prompt}</Text>
                      <Picks label={q.prompt} value={String(pick[i] ?? -1)} onChange={(k) => setPick((p) => p.map((x, n) => (n === i ? Number(k) : x)))} options={q.options.map((o, k) => ({ id: String(k), label: o }))} />
                      {r ? <Text style={{ color: r.right ? c.ok : c.bad, fontSize: type.small }}>{r.right ? 'Right last time.' : 'Wrong last time.'}{r.explain ? ` ${r.explain}` : ''}</Text> : null}
                    </View>);
                })}
                {said ? <Note kind="warn">{said}</Note> : null}
                <Button title="Send my answers" busy={sending} onPress={send} />
              </>)}
          </Panel>
        </>) : null}
    </Page>
  );
}

function SceneView({ sc }: { sc: Scene }) {
  const { c } = useTheme();
  return (
    <View style={{ gap: space.xs, paddingVertical: space.xs }}>
      <Text style={{ color: c.text, fontSize: type.body, fontWeight: '600' }}>{sc.caption}</Text>
      {sc.say && sc.say !== sc.caption ? <P quiet>{sc.say}</P> : null}
      {sc.points?.map((p, k) => <View key={k} style={{ flexDirection: 'row', gap: space.s }}><Text style={{ color: c.text }}>{'•'}</Text><Text style={{ flex: 1, color: c.text, fontSize: type.body }}>{p}</Text></View>)}
      {sc.image ? <Photo uri={`${BRAND.site}${sc.image.src}`} alt={sc.image.alt} /> : null}
      {sc.visual ? <VisualView v={sc.visual} /> : null}
    </View>
  );
}

/** The "See it" pictures as native views: a flow, Do and Do not pairs, an icon list, or an annotated screen. Every one has its alt text. */
function VisualView({ v }: { v: Visual }) {
  const { c } = useTheme();
  const head = <Text accessibilityRole="header" style={{ color: c.text, fontSize: type.body, fontWeight: '700' }}>{v.heading}</Text>;
  const box = { borderWidth: 1, borderColor: c.line, borderRadius: radius.inner, padding: space.m, gap: space.s, backgroundColor: c.card };
  if (v.kind === 'flow') return (
    <View accessible accessibilityLabel={v.alt} style={box}>{head}
      {v.steps.map((s, i) => <View key={i} style={{ flexDirection: 'row', gap: space.m, alignItems: 'center' }}><View style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: c.ink, alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: c.onInk, fontWeight: '700' }}>{i + 1}</Text></View><Text style={{ flex: 1, color: c.text, fontSize: type.body }}>{s.label}</Text></View>)}
    </View>);
  if (v.kind === 'dodont') return (
    <View accessible accessibilityLabel={v.alt} style={box}>{head}
      {v.pairs.map((p, i) => <View key={i} style={{ gap: space.xs }}><Text style={{ color: c.ok, fontSize: type.body }}><Text style={{ fontWeight: '700' }}>Do </Text>{p.do}</Text><Text style={{ color: c.bad, fontSize: type.body }}><Text style={{ fontWeight: '700' }}>Do not </Text>{p.dont}</Text></View>)}
    </View>);
  if (v.kind === 'icons') return (
    <View accessible accessibilityLabel={v.alt} style={box}>{head}
      {v.items.map((it, i) => <View key={i} style={{ flexDirection: 'row', gap: space.s }}><Text style={{ color: c.accentInk }}>{'•'}</Text><Text style={{ flex: 1, color: c.text, fontSize: type.body }}>{it.text}</Text></View>)}
    </View>);
  return (
    <View style={{ gap: space.xs }}>{head}
      <View>
        <Photo uri={`${BRAND.site}${v.src}`} alt={v.alt} ratio={v.w / v.h} />
        {v.pins?.map((p) => <View key={p.n} accessible={false} style={{ position: 'absolute', left: `${p.x}%`, top: `${p.y}%`, width: 22, height: 22, borderRadius: 11, backgroundColor: c.ink, alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: c.onInk, fontSize: type.tiny, fontWeight: '700' }}>{p.n}</Text></View>)}
      </View>
      {v.pins?.map((p) => <Text key={p.n} style={{ color: c.text, fontSize: type.small }}>{p.n}. {p.label}</Text>)}
      {v.text ? <Text style={{ color: c.text2, fontSize: type.small }}>{v.text}</Text> : null}
    </View>);
}
