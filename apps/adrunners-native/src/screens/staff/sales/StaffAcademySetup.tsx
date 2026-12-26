import { useState } from 'react';
import { Switch, Text, View } from 'react-native';
import { Button, Card, Field, H2, Said, P, Row, success, useTheme } from '../../../ui';
import { space, type } from '../../../theme';
import type { AcademyAdminData, AdminSection } from '@almash/kit/learn';
import { StaffGate } from '../StaffGate';
import { when } from '../words';
import { bpsPct, scenesText } from './sales';
import { salesApi } from './salesSession';
import { Page, Panel, Small, useCall } from './shared';

type Change = Record<string, string | number | boolean>;

/** Academy setup (Admin): pass mark and gate, progress per person, paths, and an edit form for every section, lesson and question. */
export function StaffAcademySetup() {
  return <StaffGate path="/staff/academy-setup">{() => <Body />}</StaffGate>;
}
function Body() {
  const { data: d, err, busy, reload } = useCall<AcademyAdminData>(salesApi.setup);
  return (
    <Page title="Academy setup" sub="The lessons and quizzes come from the repository (docs/academy). An edit here is kept when new content arrives; the section then shows Edited here." busy={busy} onRefresh={reload} err={err} loaded={!!d}>
      {d ? (
        <>
          <Settings d={d} onSaved={reload} />
          <Panel title="Progress">
            {d.progress.length === 0 ? <P quiet>No staff yet.</P> : d.progress.map((p) => <Row key={p.staff_id} title={p.name} detail={`${p.role}, ${p.passed} of ${p.total} passed, ${p.attempts} attempts`} trailing={p.last_at ? when(p.last_at) : undefined} />)}
          </Panel>
          <Panel title="Paths">
            {d.paths.length === 0 ? <P quiet>No path yet. Paths come from docs/academy/paths.json.</P> : d.paths.map((p) => <View key={p.code}><Text style={{ fontWeight: '700' }}>{p.title}</Text><Small>for {p.roles.join(', ')}: {p.sections.length ? p.sections.join(', ') : 'no sections yet'}</Small></View>)}
          </Panel>
          {d.sections.map((s) => <SectionEditor key={s.slug} s={s} onSaved={reload} />)}
        </>) : null}
    </Page>
  );
}

/** Sends one change; shows the site's refusal in plain words. */
function useSave(onSaved: () => void) {
  const [said, setSaid] = useState<{ ok: boolean; m: string } | null>(null);
  const [busy, setBusy] = useState(false);
  async function save(change: Change) {
    setBusy(true); setSaid(null);
    const r = await salesApi.saveSetup(change);
    setBusy(false);
    if (r.ok) { success(); setSaid({ ok: true, m: 'Saved.' }); onSaved(); } else setSaid({ ok: false, m: r.error });
  }
  return { save, busy, said, note: said ? <Said ok={said.ok}>{said.m}</Said> : null };
}

function Settings({ d, onSaved }: { d: AcademyAdminData; onSaved: () => void }) {
  const { c } = useTheme();
  const [pass, setPass] = useState(String(Math.round(d.settings.pass_bps / 100)));
  const [gate, setGate] = useState(d.settings.gate);
  const s = useSave(onSaved);
  return (
    <Panel title="Pass mark and gate">
      <Field label={`Pass mark in percent (now ${bpsPct(d.settings.pass_bps)})`} value={pass} onChangeText={setPass} keyboardType="numeric" maxLength={3} />
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.m, minHeight: 44 }}>
        <Text style={{ flex: 1, color: c.text, fontSize: type.body }}>Gate: staff open only the academy and the guide until they pass their path</Text>
        <Switch value={gate} onValueChange={setGate} accessibilityLabel="Gate" />
      </View>
      {s.note}
      <Button title="Save settings" busy={s.busy} onPress={() => s.save({ op: 'settings', pass_pct: pass, gate })} />
    </Panel>
  );
}

function SectionEditor({ s, onSaved }: { s: AdminSection; onSaved: () => void }) {
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState(s.title); const [blurb, setBlurb] = useState(s.blurb);
  const sec = useSave(onSaved);
  return (
    <Card>
      <H2>{s.title}{s.edited ? ' (Edited here)' : ''}</H2>
      <Button kind="quiet" title={open ? 'Close the editor' : 'Edit this section'} onPress={() => setOpen(!open)} />
      {open ? (
        <>
          <Field label="Title" value={title} onChangeText={setTitle} maxLength={100} />
          <Field label="Blurb" value={blurb} onChangeText={setBlurb} maxLength={400} />
          {sec.note}
          <Button kind="quiet" title="Save section" busy={sec.busy} onPress={() => sec.save({ op: 'section', slug: s.slug, title, blurb })} />
          {s.lessons.map((l) => <LessonEditor key={l.id} l={l} onSaved={onSaved} />)}
          {s.questions.map((q) => <QuestionEditor key={q.id} q={q} onSaved={onSaved} />)}
          <QuestionEditor slug={s.slug} onSaved={onSaved} />
        </>) : null}
    </Card>
  );
}

function LessonEditor({ l, onSaved }: { l: AdminSection['lessons'][number]; onSaved: () => void }) {
  const [title, setTitle] = useState(l.title); const [scenes, setScenes] = useState(scenesText(l.scenes));
  const s = useSave(onSaved);
  return (
    <View style={{ gap: space.s }}>
      <H2>{`Lesson ${l.sort + 1}: ${l.title}`}</H2>
      <Field label="Title" value={title} onChangeText={setTitle} maxLength={100} />
      <Field label={'Scenes (one per block; first line the caption, "- " lines are points, "Say:" is read aloud)'} value={scenes} onChangeText={setScenes} multiline speak={false} numberOfLines={8} />
      {s.note}
      <Button kind="quiet" title="Save lesson" busy={s.busy} onPress={() => s.save({ op: 'lesson', id: l.id, title, scenes })} />
    </View>
  );
}

function QuestionEditor({ q, slug, onSaved }: { q?: AdminSection['questions'][number]; slug?: string; onSaved: () => void }) {
  const [prompt, setPrompt] = useState(q?.prompt ?? ''); const [options, setOptions] = useState(q?.options.join('\n') ?? '');
  const [answer, setAnswer] = useState(String(q ? q.answer + 1 : 1)); const [explain, setExplain] = useState(q?.explain ?? '');
  const [ask, setAsk] = useState(false);
  const s = useSave(onSaved);
  const body = { prompt, options, answer: Number(answer), explain };
  return (
    <View style={{ gap: space.s }}>
      <H2>{q ? `Question ${q.sort + 1}: ${q.prompt}` : 'Add a question'}</H2>
      <Field label="Question" value={prompt} onChangeText={setPrompt} maxLength={400} />
      <Field label="Options (one per line, 2 to 6)" value={options} onChangeText={setOptions} multiline speak={false} numberOfLines={4} />
      <Field label="Right option (its number in the list)" value={answer} onChangeText={setAnswer} keyboardType="numeric" maxLength={1} />
      <Field label="Why (shown after a try)" value={explain} onChangeText={setExplain} maxLength={600} />
      {s.note}
      <Button kind="quiet" title={q ? 'Save question' : 'Add question'} busy={s.busy} onPress={() => s.save(q ? { op: 'question', id: q.id, ...body } : { op: 'question_add', slug: slug!, ...body })} />
      {q ? (ask ? <Button kind="accent" title="Yes, delete this question" busy={s.busy} onPress={() => s.save({ op: 'question_delete', id: q.id })} /> : <Button kind="quiet" title="Delete question" onPress={() => setAsk(true)} />) : null}
    </View>
  );
}
