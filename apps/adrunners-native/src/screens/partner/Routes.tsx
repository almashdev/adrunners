import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Alert, AppState, Image, Linking, Platform, Text, View } from 'react-native';
import { directionsTo, mapsLink } from '@almash/kit/native-app/directions';
import { nextCard, progressWords, STATE_WORDS, type Track } from '@almash/kit/steps';
import { BRAND } from '../../brand';
import { glance } from '../../glance';
import { go } from '../../nav';
import { Badge, Button, Card, Empty, Field, H1, H2, KV, Note, Said, P, Pressy, Queues, Screen, success, TodayHead, useTheme } from '../../ui';
import { radius, space, type } from '../../theme';
import { Check, Chips } from '../account/controls';
import { Ready } from '../../ready';
import type { RouteProps } from '../registry';
import type { MyRoute, RoutesPage } from './api';
import { photosNeeded, PICK_MOST, type Waiting } from './route-queue';
import { addProblem, openMap, photoSource, pickPhotos, place, queue, routeAlerts, savedPage, savePage, send, takePhoto } from './route-native';
import { Expired, keep, useToken } from './Partner';
import { PullPage, useLoad, type PageRow } from './Shared';
import { partnerApi } from './session';

// The distributor's routes, native (the site's /my-routes/[token]): one route open at a time, big buttons for one hand, photos
// that wait on the phone and send themselves. Every rule (how many photos, whose route it is) is the database's.
const NO_NET = 'No signal. Try again when you have a bar or two.';
type Step = Record<string, string | boolean>;
type Act = (what: string, make?: () => Step | Promise<Step>) => Promise<void>;

/** on: the route a phone alert is about (?on=), open when the page opens. */
export function RoutesBody({ token, fromLink, on }: { token: string; fromLink?: string; on?: string | null }) {
  const fn = useCallback(() => partnerApi.routes(token), [token]);
  const { data, err, reload } = useLoad(fn);
  const [page, setPage] = useState<RoutesPage | null>(null);
  const [items, setItems] = useState<Waiting[]>([]);
  const [offline, setOffline] = useState(false), [sent, setSent] = useState(0);
  const [openId, setOpenId] = useState<string | null | undefined>(undefined);
  const [alerts, setAlerts] = useState<{ ok: boolean; message: string } | null>(null);
  useEffect(() => { if (data) { setPage(data); keep('distributor', token, fromLink); } }, [data, token, fromLink]);
  useEffect(() => { if (page) void savePage(token, page); }, [page, token]);
  // no signal on opening: the page read last time, so photos can still be taken
  useEffect(() => { if (err?.code === 'offline') { setOffline(true); savedPage(token).then((p) => { if (p) setPage((x) => x ?? p); }); } }, [err, token]);
  const ids = (page?.routes ?? []).map((r) => r.id).join(',');
  const look = useCallback(async () => setItems(await queue.waiting(ids ? ids.split(',') : [])), [ids]);

  const flush = useCallback(async () => {
    if (!ids) return;
    let any = false;
    const how = await queue.flush(ids.split(','), (w) => send(token, w), async (w, s) => { if ('done' in s) { any = true; setSent((n) => n + 1); } await look(); });
    if (how === 'busy') return;
    setOffline(how === 'later');
    if (how === 'sent') setSent(0);
    await look();
    if (any) await reload();
  }, [ids, token, look, reload]);
  useEffect(() => {
    void flush();
    const t = setInterval(() => { void flush(); }, 15_000), s = AppState.addEventListener('change', (v) => { if (v === 'active') void flush(); });
    return () => { clearInterval(t); s.remove(); };
  }, [flush]);

  const step = useCallback(async (b: Step): Promise<string | null> => {
    const r = await partnerApi.routeStep(token, b);
    if (r.ok) { success(); setPage(r.data); setOffline(false); void glance.run(true); return null; }
    if (r.code === 'offline') setOffline(true);
    return r.code === 'offline' ? NO_NET : r.error;
  }, [token]);
  const added = useCallback(async () => { await look(); void flush(); }, [look, flush]);

  if (err?.code === 'not_found') return <Expired kind="distributor" />;
  const d = page, waits = items.filter((w) => !w.error).length;
  const live = d?.routes.find((r) => r.status === 'started' || r.status === 'sent_back')?.id ?? (d?.routes.length === 1 ? d.routes[0]!.id : null);
  const open = openId === undefined ? d?.routes.find((r) => r.id === on)?.id ?? live : openId;
  const rows: PageRow[] = !d ? [] : [
    { key: 'h', wide: true, node: <TodayHead eyebrow={d.words.tag} title={d.name} actions={[{ label: d.words.statement, icon: 'file-text', onPress: () => go(`/my-statement/${token}`) }]} /> },
    ...(d.tiles?.length ? [{ key: 'money', wide: true, node: <Queues tiles={d.tiles} /> }] : []),
    ...(waits || offline ? [{ key: 'sync', node: <Card><Note kind="warn">{waits ? `${waits} waiting to send. ${offline ? 'They go by themselves when you have signal.' : `${sent ? `${sent} of ${sent + waits} sent. ` : ''}You can put the phone away: what is left goes on when you open the app.`}` : 'No signal right now.'}</Note>{offline && waits ? <Button kind="quiet" title="Try now" onPress={() => { void flush(); }} /> : null}</Card> }] : []),
    ...(d.steps && nextCard(d.steps) ? [{ key: 'step', node: <View style={{ gap: space.s }}><StepCard t={d.steps} />{d.terms_to_sign ? <TermsButton token={token} title="Read and sign the program terms" quiet /> : null}</View> }]
      : d.next ? [{ key: 'next', node: <NextCard n={d.next} token={token} onRoute={(id) => setOpenId(id)} /> }] : []),
    ...(d.routes.length ? [] : [{ key: 'none', node: <Card><P quiet>{d.words.none}</P></Card> }]),
    ...d.groups.flatMap((g) => [
      { key: `g-${g.key}`, wide: true, node: <H2>{g.title}</H2> },
      ...g.ids.map((id) => d.routes.find((r) => r.id === id)).filter((r): r is MyRoute => !!r).map((r) => ({ key: r.id, node: (
        <RouteCard r={r} d={d} token={token} open={open === r.id} onOpen={() => setOpenId(open === r.id ? null : r.id)} step={step} added={added} waits={items.filter((w) => w.route === r.id)} onDrop={async (w) => { await queue.drop(w); await look(); }} />) }))
    ]),
    ...(d.coming ? [{ key: 'coming', node: (
      <Card>
        <H2>{d.words.forecast?.title ?? 'What is coming'}</H2>
        {d.coming.rows.map((r) => <KV key={r.id} k={`${r.name}. ${r.line}`} v={r.pay} />)}
        <P>{d.coming.totals.join(' ')}</P>
        <P quiet>{d.words.forecast?.note}</P>
      </Card>) }] : []),
    { key: 'foot', node: (
      <View style={{ gap: space.s }}>
        <Button kind="quiet" title="Turn on alerts for new routes" onPress={async () => setAlerts(await routeAlerts(token))} />
        {alerts ? <Said ok={alerts.ok}>{alerts.message}</Said> : null}
      </View>) }
  ];
  return <PullPage rows={rows} loading={!d} err={err ? err.text : null} onRefresh={async () => { await reload(); await flush(); }} onTryAgain={reload} />;
}

/** The one thing to do now across every route, as on the site. */
function NextCard({ n, token, onRoute }: { n: NonNullable<RoutesPage['next']>; token: string; onRoute: (id: string) => void }) {
  return (
    <Card>
      <P quiet>Your next step</P>
      <H2>{n.title}</H2>
      <P>{n.why}</P>
      {n.to === 'terms' ? <TermsButton token={token} title={n.button} /> : <Button title={n.button} onPress={() => (n.route ? onRoute(n.route) : go(`/my-statement/${token}`))} />}
    </Card>
  );
}
/** Opens the document to sign in the phone's browser: the same page as the link in the email. */
function TermsButton({ token, title, quiet = false }: { token: string; title: string; quiet?: boolean }) {
  const [busy, setBusy] = useState(false), [bad, setBad] = useState<string | null>(null);
  return (
    <View style={{ gap: space.xs }}>
      <Button kind={quiet ? 'quiet' : 'primary'} title={title} busy={busy} onPress={async () => { setBusy(true); setBad(null); const r = await partnerApi.termsLink(token); setBusy(false); if (r.ok) Linking.openURL(`${BRAND.site}${r.data.path}`).catch(() => setBad('The page did not open. Use the link in your email.')); else setBad(r.code === 'offline' ? NO_NET : r.error); }} />
      {bad ? <Note kind="bad">{bad}</Note> : null}
    </View>
  );
}
/** The one thing to do now for a new distributor, as on the site (kit steps). */
function StepCard({ t }: { t: Track }) {
  const [all, setAll] = useState(false), n = nextCard(t);
  if (!n) return null;
  return (
    <Card>
      <P quiet>{`${n.yours ? 'Your turn' : 'With AdRunners'}. ${progressWords(t)}.`}</P>
      <H2>{n.title}</H2>
      {n.why ? <P>{n.why}</P> : null}
      {n.left.map((x) => <P key={x}>{x}</P>)}
      <P quiet>{`Time: ${n.time}.${n.bring ? ` Have ready: ${n.bring}.` : ''}${n.after ? ` After this: ${n.after}.` : ''}`}</P>
      <Button kind="quiet" title={all ? 'Hide the steps' : 'All steps'} onPress={() => setAll(!all)} />
      {all ? t.stages.filter((s) => s.state !== 'not_needed').map((s) => <P key={s.code} quiet={s.state !== 'current'}>{`${s.label}: ${STATE_WORDS[s.state]}`}</P>) : null}
    </Card>
  );
}

function RouteCard({ r, d, token, open, onOpen, step, added, waits, onDrop }: { r: MyRoute; d: RoutesPage; token: string; open: boolean; onOpen: () => void; step: (b: Step) => Promise<string | null>; added: () => Promise<void>; waits: Waiting[]; onDrop: (id: string) => Promise<void> }) {
  const { c } = useTheme();
  const [busy, setBusy] = useState<string | null>(null), [bad, setBad] = useState<string | null>(null), [no, setNo] = useState(false), [why, setWhy] = useState('');
  const running = useRef(false);
  const act: Act = async (what, make) => {
    if (running.current) return;
    running.current = true; setBusy(what); setBad(null);
    const e = await step({ what, id: r.id, ...(make ? await make() : {}) });
    running.current = false; setBusy(null); setBad(e);
  };
  const live = r.status === 'started' || r.status === 'sent_back', line = d.lines[r.id];
  return (
    <Card>
      <Pressy onPress={onOpen} label={`${r.name}. ${line?.state ?? ''}. ${open ? 'Close' : 'Open'}`}>
        <View style={{ gap: space.xs }}>
          <Text style={{ color: c.text, fontSize: type.h2, fontWeight: '700' }}>{r.name}</Text>
          <Text style={{ color: c.text2, fontSize: type.small }}>{line?.sub}</Text>
          <View style={{ flexDirection: 'row' }}><Badge kind={r.status === 'approved' ? 'ok' : r.status === 'sent_back' ? 'warn' : 'accent'}>{line?.state ?? r.status}</Badge></View>
        </View>
      </Pressy>
      {open ? (
        <View style={{ gap: space.m, paddingTop: space.m }}>
          {r.back_reason ? <Note kind="warn">{`Please fix: ${r.back_reason}`}</Note> : null}
          {r.instructions ? <P>{r.instructions}</P> : null}
          {r.streets ? <Fold title="Streets" start={!live}><P>{r.streets}</P></Fold> : null}
          {r.status !== 'approved' && r.status !== 'finished' ? <Button kind="quiet" title="Directions" onPress={() => { const to = directionsTo(`${r.hood}, ${r.area}, Ontario`); Linking.openURL(mapsLink(to, Platform.OS) ?? to).catch(() => undefined); }} /> : null}
          {r.map ? <MapButton token={token} id={r.id} type={r.map} /> : null}
          {r.status === 'offered' || r.status === 'accepted' ? (
            <>
              <P quiet>{line?.pay}</P>
              <Rules d={d} />
              {r.status === 'offered' ? <Button title="Accept this route" busy={busy === 'accept'} disabled={!!busy} onPress={() => act('accept')} /> : null}
              {r.status === 'accepted' && line?.ready ? <Ready lines={line.ready} what="this route" open={() => null} /> : null}
              {r.status === 'accepted' && r.due_from <= d.today ? (
                <>
                  <Button title="Start the route" busy={busy === 'start'} disabled={!!busy} onPress={() => act('start', place)} />
                  <P quiet>Your phone asks to use your location. Our office sees where each photo was taken. The advertiser only sees rounded dots, never your name.</P>
                </>) : null}
              {no ? (
                <View style={{ gap: space.s }}>
                  <Field label="Why not?" value={why} onChangeText={setWhy} maxLength={500} multiline />
                  <Button title="Give the route back" busy={busy === 'decline'} disabled={!!busy || why.trim().length < 3} onPress={() => act('decline', () => ({ reason: why.trim() }))} />
                  <Button kind="quiet" title="Back" onPress={() => setNo(false)} />
                </View>) : <Button kind="quiet" title="I cannot do it" onPress={() => setNo(true)} />}
            </>) : null}
          {live ? <Work r={r} d={d} token={token} act={act} busy={busy} waits={waits} added={added} onDrop={onDrop} /> : null}
          {r.status === 'finished' || r.status === 'approved' ? <P>{`${(r.doors_done ?? 0).toLocaleString('en-CA')} doors, ${r.photos.length} photos. ${r.status === 'finished' ? 'Our office checks it, then it goes on your pay statement.' : 'It is on your pay statement.'}`}</P> : null}
          {bad ? <Note kind="bad">{bad}</Note> : null}
        </View>) : null}
    </Card>
  );
}

function Fold({ title, start = false, children }: { title: string; start?: boolean; children: ReactNode }) {
  const [open, setOpen] = useState(start);
  return <View style={{ gap: space.s }}><Button kind="quiet" title={open ? `Hide: ${title}` : title} onPress={() => setOpen(!open)} />{open ? children : null}</View>;
}
const Rules = ({ d }: { d: RoutesPage }) => <Fold title="The rules at every door"><View style={{ gap: space.xs }}>{d.words.rules.map((x) => <P key={x}>{x}</P>)}</View></Fold>;
function MapButton({ token, id, type: mime }: { token: string; id: string; type: string }) {
  const [busy, setBusy] = useState(false), [bad, setBad] = useState<string | null>(null);
  return <View style={{ gap: space.xs }}><Button kind="quiet" title="Open the map" busy={busy} onPress={async () => { setBusy(true); setBad(await openMap(token, id, mime)); setBusy(false); }} />{bad ? <Note kind="bad">{bad}</Note> : null}</View>;
}

function Work({ r, d, token, act, busy, waits, added, onDrop }: { r: MyRoute; d: RoutesPage; token: string; act: Act; busy: string | null; waits: Waiting[]; added: () => Promise<void>; onDrop: (id: string) => Promise<void> }) {
  const { c } = useTheme();
  const [panel, setPanel] = useState<'problem' | 'finish' | null>(null), [making, setMaking] = useState(false), [note, setNote] = useState<{ kind: 'ok' | 'bad'; text: string } | null>(null);
  const [kind, setKind] = useState('no_flyers'), [text, setText] = useState(''), [doors, setDoors] = useState(String(r.doors_done ?? '')), [rules, setRules] = useState(false);
  const pics = waits.filter((w) => w.kind === 'photo'), left = waits.filter((w) => !w.error).length, have = r.photos.length, refused = pics.filter((w) => w.error), going = pics.length - refused.length;
  const need = photosNeeded(r.doors_planned, d), needNow = photosNeeded(Number(doors) || r.doors_planned, d);
  async function shot() {
    setMaking(true); setNote(null);
    try { if (await takePhoto(r.id)) await added(); } catch (e) { setNote({ kind: 'bad', text: e instanceof Error && /^Allow/.test(e.message) ? e.message : 'That photo could not be saved. Take it again.' }); }
    setMaking(false);
  }
  async function pick() {
    setMaking(true); setNote(null);
    try { const m = await pickPhotos(r.id, d.routes); if (m) { setNote({ kind: 'ok', text: m }); await added(); } } catch (e) { setNote({ kind: 'bad', text: e instanceof Error && /^Allow/.test(e.message) ? e.message : 'Those photos could not be read. Choose them again.' }); }
    setMaking(false);
  }
  async function problem() {
    setMaking(true);
    try { await addProblem(r.id, kind, text.trim()); setText(''); setPanel(null); setNote({ kind: 'ok', text: 'Noted.' }); await added(); } catch { setNote({ kind: 'bad', text: 'That note could not be saved. Try again.' }); }
    setMaking(false);
  }
  const tile = { width: 72, height: 72, borderRadius: radius.inner, backgroundColor: c.surface };
  return (
    <View style={{ gap: space.m }}>
      <Text accessibilityLiveRegion="polite" style={{ color: c.text, fontSize: type.body, fontWeight: '700' }}>{`${have} ${have === 1 ? 'photo' : 'photos'}, ${need} needed${going ? `. ${going} waiting` : ''}`}</Text>
      <Button title="Take a photo" busy={making} onPress={shot} />
      <Button kind="quiet" title={`Choose photos, up to ${PICK_MOST}`} disabled={making} onPress={pick} />
      {note ? <Note kind={note.kind}>{note.text}</Note> : null}
      {refused.length ? <Note kind="bad">{`${refused.length} ${refused.length === 1 ? 'photo was' : 'photos were'} not accepted. ${refused[0]!.error} Tap a red photo to remove it.`}</Note> : null}
      {have || pics.length ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
          {pics.map((w) => w.error
            ? <Pressy key={w.id} label={`${w.error} Tap to remove.`} onPress={() => onDrop(w.id)}><View style={[tile, { alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: c.bad }]}><Text style={{ color: c.bad, fontSize: type.small, fontWeight: '700' }}>Remove</Text></View></Pressy>
            : <Image key={w.id} source={{ uri: w.uri }} accessibilityLabel="Photo waiting to send" style={[tile, { opacity: 0.5 }]} />)}
          {r.photos.slice(-11).reverse().map((p) => (
            <Pressy key={p.id} label="Photo sent. Tap to remove it." disabled={!!busy} onPress={() => Alert.alert('Remove this photo?', undefined, [{ text: 'Keep it', style: 'cancel' }, { text: 'Remove', style: 'destructive', onPress: () => { void act('photo_remove', () => ({ item: p.id })); } }])}>
              <Image source={photoSource(token, p.id)} style={tile} /></Pressy>))}
        </View>) : null}
      {waits.filter((w) => w.kind === 'problem' && w.error).map((w) => <View key={w.id} style={{ gap: space.xs }}><Note kind="bad">{`Your note did not send: ${w.error}`}</Note><Button kind="quiet" title="Remove this note" onPress={() => onDrop(w.id)} /></View>)}
      {r.problems.map((p) => <P key={p.id} quiet>{`${d.words.problems[p.kind] ?? p.kind}${p.note ? `: ${p.note}` : ''}`}</P>)}
      {panel === 'problem' ? (
        <View style={{ gap: space.m }}>
          <Chips label="What is the problem?" value={kind} onChange={setKind} options={Object.entries(d.words.problems).map(([id, label]) => ({ id, label }))} />
          <Field label="Where, or anything to add" value={text} onChangeText={setText} maxLength={500} />
          <Button title="Save the note" busy={making} onPress={problem} />
          <Button kind="quiet" title="Back" onPress={() => setPanel(null)} />
        </View>
      ) : panel === 'finish' ? (
        <View style={{ gap: space.m }}>
          <Field label="Doors you delivered" value={doors} onChangeText={(v) => setDoors(v.replace(/\D/g, '').slice(0, 5))} inputMode="numeric" keyboardType="number-pad" />
          {Number(doors) > 0 ? <P quiet>{`It needs ${needNow} photos and you have ${have}.`}</P> : null}
          <Check label={d.words.rules_done} value={rules} onChange={setRules} />
          <Field label="Anything we should know (optional)" value={text} onChangeText={setText} maxLength={500} />
          {left > 0 ? <Note kind="warn">{`${left} still waiting to send. You can finish when they are gone.`}</Note> : null}
          {left === 0 && (!Number(doors) || !rules) ? <P quiet>{`Still needed: ${[!Number(doors) && 'the doors you delivered', !rules && 'the tick for the signs'].filter(Boolean).join(' and ')}.`}</P> : null}
          <Button title="Finish the route" busy={busy === 'finish'} disabled={!!busy || left > 0 || !Number(doors) || !rules} onPress={() => act('finish', () => ({ doors, rules, note: text.trim() }))} />
          <Button kind="quiet" title="Back" onPress={() => setPanel(null)} />
        </View>
      ) : (
        <View style={{ gap: space.s }}>
          <Button kind="quiet" title="Problem" onPress={() => setPanel('problem')} />
          <Button kind="quiet" title="Finish" onPress={() => setPanel('finish')} />
        </View>)}
      <Rules d={d} />
    </View>
  );
}

const onOf = (path?: string) => new URLSearchParams(path?.split('?')[1] ?? '').get('on');
/** /my-routes/[token] */
export function DistributorRoutes({ path, params }: RouteProps) { return <RoutesBody token={params.token ?? ''} fromLink={params.token ?? ''} on={onOf(path)} />; }
/** /my-routes, and the portal's first tab: the routes of the link kept on this phone. */
export function DistributorRoutesHome({ path }: Partial<RouteProps>) {
  const t = useToken('distributor');
  if (t === undefined) return <Screen><P quiet>One moment.</P></Screen>;
  return t ? <RoutesBody token={t} on={onOf(path)} /> : <Screen><Empty title="No routes page yet" body="Open the link in your email to add your routes." /></Screen>;
}
