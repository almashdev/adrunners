import { useCallback, useEffect, useState } from 'react';
import { Image, Share, Text, View } from 'react-native';
import { ADDRESS_SOON } from '../../brand';
import { go } from '../../nav';
import { Badge, Button, Card, Empty, Field, Fold, H2, H3, Icon, KV, Note, P, Sheet, Small, success, useTheme } from '../../ui';
import { font, radius, space, type } from '../../theme';
import type { RouteProps } from '../registry';
import { MultiChips, Says, type Said } from '../account/controls';
import { OpsPage } from '../staff/ops/parts';
import { headers, pickArtwork, staffSource, uploadFile } from '../staff/ops/native';
import { staffClient } from '../staff/session';
import { day } from '../staff/words';
import { draftOf, draftProblem, mineApi, typedHandle, type MyPageData, type PlanCard } from './model';

const mine = mineApi(staffClient);
const PHOTO = '/staff/my-page/photo';

/** One change at a time, with what the server said about it. A plan that needs a payment opens its pay page. */
function useAct(reload: () => void) {
  const [busy, setBusy] = useState(''), [said, setSaid] = useState<Said>(null);
  const act = async (key: string, b: Record<string, unknown>) => {
    setBusy(key); setSaid(null);
    const r = await mine.act(b);
    setBusy('');
    if (!r.ok) { setSaid({ kind: 'bad', text: r.error }); return false; }
    if (r.data.go) { go(r.data.go); return true; }
    success(); setSaid({ kind: 'ok', text: r.data.message }); reload();
    return true;
  };
  return { act, busy, said, setSaid };
}

function State({ d, reload }: { d: MyPageData; reload: () => void }) {
  const g = d.mine.page, { act, busy, said } = useAct(reload);
  if (!g) return <Note kind="accent">Save your page first. Then you can publish it.</Note>;
  const url = g.domain?.live ? `https://${g.domain.name}` : d.origin ? `${d.origin}/p/${g.handle}` : null;
  return (
    <Card>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: space.m }}><H2>{g.live ? 'Your page is live' : 'Your page is a draft'}</H2><Badge kind={g.taken_down ? 'bad' : g.live ? 'ok' : 'quiet'}>{g.taken_down ? 'Taken down' : g.live ? 'Live' : 'Draft'}</Badge></View>
      {g.taken_down ? <Note kind="bad">{`An Admin took your page down: ${g.taken_down_reason ?? ''}`}</Note> : <Small>{g.live ? url?.replace(/^https?:\/\//, '') ?? ADDRESS_SOON : 'Only you can see it.'}</Small>}
      {g.live ? <>{url ? <Button icon="share-2" title="Share my page" onPress={() => Share.share({ message: url }).catch(() => undefined)} /> : null}<Button kind="quiet" title="Open my page" onPress={() => go(`/p/${g.handle}`)} /></> : null}
      {g.taken_down ? null : <Button kind={g.live ? 'ghost' : 'primary'} title={g.live ? 'Unpublish' : 'Publish'} busy={busy === 'live'} onPress={() => act('live', { do: g.live ? 'unpublish' : 'publish' })} />}
      <Says said={said} />
    </Card>
  );
}

function Photo({ d, reload }: { d: MyPageData; reload: () => void }) {
  const [h, setH] = useState<Record<string, string> | null>(null), [busy, setBusy] = useState(false), [said, setSaid] = useState<Said>(null);
  useEffect(() => { headers().then(setH); }, []);
  async function send(from: 'library' | 'camera' | null) {
    setSaid(null);
    try {
      const f = from ? await pickArtwork(from) : null;
      if (from && !f) return;
      setBusy(true);
      const r = await uploadFile(PHOTO, { do: from ? 'add' : 'off' }, f, 'Saved.');
      setBusy(false); setSaid({ kind: r.ok ? 'ok' : 'bad', text: r.message }); if (r.ok) { success(); reload(); }
    } catch (e) { setBusy(false); setSaid({ kind: 'bad', text: e instanceof Error ? e.message : 'The photo did not go through. Try again.' }); }
  }
  return (
    <Card>
      <H2>Photo</H2>
      {d.photo && h ? <Image source={staffSource(`${PHOTO}?v=${d.photo}`, h)} style={{ width: 96, height: 96, borderRadius: 48 }} accessibilityLabel="Your photo now" /> : <P quiet>A clear photo of your face helps people write to you.</P>}
      <Button kind="quiet" icon="image" title={d.photo ? 'Pick another photo' : 'Pick a photo'} busy={busy} onPress={() => send('library')} />
      <Button kind="quiet" icon="camera" title="Take a photo" disabled={busy} onPress={() => send('camera')} />
      {d.photo ? <Button kind="ghost" title="Remove the photo" disabled={busy} onPress={() => send(null)} /> : null}
      <Says said={said} />
    </Card>
  );
}

function Editor({ d, reload }: { d: MyPageData; reload: () => void }) {
  const [f, setF] = useState(() => draftOf(d)), { act, busy, said, setSaid } = useAct(reload), g = d.mine.page, limit = d.mine.item_limit;
  const set = (k: 'name' | 'headline' | 'bio') => (v: string) => setF((x) => ({ ...x, [k]: v }));
  // the server keeps the areas and runs of now: one that ended while the page was open is dropped here too
  const ids = new Set(d.choices.map((c) => c.id)), items = f.items.filter((i) => ids.has(i));
  const chips = (kind: string, label: string) => { const o = d.choices.filter((c) => c.id.startsWith(kind)); return o.length ? <MultiChips label={label} options={o.map((c) => ({ id: c.id, label: c.title }))} values={items} onChange={(v) => setF((x) => ({ ...x, items: v }))} /> : null; };
  const save = () => { const bad = draftProblem({ ...f, handle: f.handle.replace(/-+$/, ''), items }, limit); if (bad) return setSaid({ kind: 'bad', text: bad }); return act('save', { do: 'save', ...f, handle: f.handle.replace(/-+$/, ''), items }); };
  return (
    <Card>
      <H2>What people see</H2>
      <Field label="Name" value={f.name} onChangeText={set('name')} maxLength={80} />
      <Field label="Page address" value={f.handle} onChangeText={(v) => setF((x) => ({ ...x, handle: typedHandle(v) }))} editable={!g?.live} autoCapitalize="none" autoCorrect={false} maxLength={30} hint={g?.live ? 'Unpublish the page to change its address.' : d.origin ? `${d.origin.replace(/^https?:\/\//, '')}/p/${f.handle || 'your-name'}` : ADDRESS_SOON} />
      <Field label="Headline" value={f.headline} onChangeText={set('headline')} maxLength={120} />
      <Field label="About you" value={f.bio} onChangeText={set('bio')} multiline maxLength={2000} />
      <View style={{ gap: space.m }}>
        <H3>{d.items_title}</H3><Small>{limit === null ? `${items.length} picked.` : `${items.length} of ${limit} picked.`}</Small>
        {chips('area:', 'Areas')}
        {d.choices.some((c) => c.id.startsWith('run:')) ? <Fold title="Runs with open slots" detail={`${items.filter((i) => i.startsWith('run:')).length} picked`}>{chips('run:', 'Pick the runs to show')}</Fold> : null}
      </View>
      <Says said={said} /><Button title="Save" busy={busy === 'save'} onPress={save} />
    </Card>
  );
}

function Domain({ d, reload }: { d: MyPageData; reload: () => void }) {
  const g = d.mine.page, [v, setV] = useState(g?.domain?.name ?? ''), { act, busy, said } = useAct(reload), at = g?.domain;
  if (!d.mine.own_domain) return <Card><H2>Your own web address</H2><P quiet>{'Pro puts your page on your own domain, with no "Powered by" line.'}</P></Card>;
  if (!g) return null;
  return (
    <Card>
      <H2>Your own web address</H2>
      <Field label="Domain" value={v} onChangeText={setV} autoCapitalize="none" autoCorrect={false} keyboardType="url" maxLength={253} placeholder="www.example.com" />
      <Says said={said} /><Button kind="quiet" title="Save the domain" busy={busy === 'domain'} onPress={() => act('domain', { do: 'domain', domain: v })} />
      {at ? <>
        <Note kind={at.live ? 'ok' : 'accent'}>{at.live ? `Your page is live at ${at.name}.` : at.verified ? `${at.name} is proven. It opens when your page is live.` : 'Add these two records where you bought the domain. We check every few minutes.'}</Note>
        {at.verified ? null : <View><KV k="CNAME" v={at.name} /><KV k="Points to" v={d.cname} /><KV k="TXT" v={`_page-verify.${at.name}`} /><KV k="Value" v={at.token} last /></View>}
      </> : null}
    </Card>
  );
}

function PlanBox({ p, busy, onPress }: { p: PlanCard; busy: boolean; onPress: () => void }) {
  const { c } = useTheme();
  return (
    <View style={{ gap: space.s, padding: space.l, borderRadius: radius.outer, borderWidth: p.price === '$0' ? 1 : 2, borderColor: p.price === '$0' ? c.line : c.ink, backgroundColor: c.card }}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between' }}><H3>{p.name}</H3>{p.mine ? <Badge>Your plan</Badge> : null}</View>
      <Text style={{ color: c.text, fontFamily: font.heavy, fontSize: type.h1 }}>{p.price}<Text style={{ color: c.text2, fontSize: type.small + 1, fontWeight: '400' }}>{` ${p.period}`}</Text></Text>
      <P quiet>{p.blurb}</P>
      {p.lines.map((l) => <View key={l.text} accessible accessibilityLabel={`${l.has ? 'Included' : 'Not included'}: ${l.text}`} style={{ flexDirection: 'row', gap: space.s, alignItems: 'center' }}><Icon name={l.has ? 'check' : 'x'} size={16} color={l.has ? c.ok : c.text2} /><Text style={{ flex: 1, color: l.has ? c.text : c.text2, fontSize: type.body, lineHeight: 22 }}>{l.text}</Text></View>)}
      {p.button ? <Button kind={p.action === 'cancel' ? 'ghost' : 'primary'} title={p.button} busy={busy} onPress={onPress} /> : null}
    </View>
  );
}
function Plan({ d, reload }: { d: MyPageData; reload: () => void }) {
  const { act, busy, said } = useAct(reload), [stop, setStop] = useState(false), v = d.plan, sent = busy !== '';
  return (
    <View style={{ gap: space.m }}>
      <H2>Your plan</H2>
      {v.notice ? <Note kind={v.notice.tone === 'warn' ? 'warn' : 'accent'}>{v.notice.text}</Note> : null}
      {v.cards_off ? <Note kind="warn">{v.cards_off}</Note> : null}
      <Says said={said} />
      {v.cards.map((p) => <PlanBox key={p.key} p={p} busy={sent} onPress={() => { if (p.action === 'cancel') setStop(true); else if (p.action) void act(p.action, { do: p.action, plan: p.key }); }} />)}
      <Small>Paid by card, and renewed from the same card until you stop it. HST is in the price.</Small>
      {v.receipts.length ? <Fold title="Receipts">{v.receipts.map((r, i) => <KV key={r.number} k={`${r.number}, ${day(r.paid_at)}`} v={r.price} last={i === v.receipts.length - 1} />)}</Fold> : null}
      <Sheet open={stop} onClose={() => setStop(false)} title="Go back to Free"><P>Your plan stays on until the end of the month you paid for. Nothing more is charged.</P><Button title="Stop my plan" busy={sent} onPress={async () => { await act('cancel', { do: 'cancel' }); setStop(false); }} /></Sheet>
    </View>
  );
}

/** /staff/my-page: a sales person's own page and plan. */
export function StaffMyPage({ path }: RouteProps) {
  const load = useCallback(() => mine.read(), []);
  return (
    <OpsPage<MyPageData | null> path={path.split('?')[0]!} title="My page" sub="Your own page on the web, with a form that sends people straight to your leads." topics={['pages', 'plans']} load={load}>
      {(d, reload, me) => (me.role !== 'sales' || !d ? <Empty title="This page is for Sales" body="Each person in Sales has their own page here." />
        : <View style={{ gap: space.l }}><State d={d} reload={reload} /><Editor d={d} reload={reload} /><Photo d={d} reload={reload} /><Domain d={d} reload={reload} /><Plan d={d} reload={reload} /></View>)}
    </OpsPage>
  );
}
