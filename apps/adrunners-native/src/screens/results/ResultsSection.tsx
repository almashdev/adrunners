import { useState } from 'react';
import { Linking, Share, Text, View } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { money } from '../../api';
import { ADDRESS_SOON } from '../../brand';
import { go } from '../../nav';
import { Button, Field, P, success, useTheme } from '../../ui';
import { paper, space, type } from '../../theme';
import { Chips, KV, Says, Section, useLoad, type Said } from '../account/controls';
import { FileButton } from '../account/parts';
import { DayBars } from './DayBars';
import { returnTimes, type PhoneResults, type Results } from './model';
import { pickPicture, res, sendPagePicture } from './native';
import { PageForm } from './PageForm';

type Change = (act: string, p: Record<string, unknown>) => Promise<{ ok: true; message: string } | { ok: false; message: string }>;
const dayOf = (iso: string) => new Date(iso).toLocaleDateString('en-CA', { month: 'long', day: 'numeric', timeZone: 'America/Toronto' });

/** The numbers and the days, in the website's words. */
export function Tally({ r, today }: { r: Results; today: string }) {
  const n = r.results;
  if (n.scans + n.views + n.enquiries + n.calls === 0) return <P quiet>{n.delivered_at ? 'No scans yet. Some people call or walk in without scanning, so ask new customers how they found you.' : 'Scans, enquiries and calls show here once your piece is on the doors.'}</P>;
  return (
    <View style={{ gap: space.m }}>
      <View><KV k="Scans" v={`${n.scans.toLocaleString('en-CA')}${n.scans ? ` from ${n.visitors.toLocaleString('en-CA')} ${n.visitors === 1 ? 'visitor' : 'visitors'}` : ''}`} strong /><KV k="Enquiries" v={n.enquiries.toLocaleString('en-CA')} strong /><KV k="Taps on call" v={n.calls.toLocaleString('en-CA')} strong />
        <KV k="Taps on directions" v={n.directions ? n.directions.toLocaleString('en-CA') : null} /><KV k="Cost per scan" v={n.cost_per_scan_cents === null ? null : money(n.cost_per_scan_cents)} /><KV k="Cost per enquiry" v={n.cost_per_enquiry_cents === null ? null : money(n.cost_per_enquiry_cents)} /></View>
      <DayBars days={n.days} today={today} />
    </View>
  );
}

/** Where the code leads: their website or their campaign page. */
export function AddressForm({ r, change }: { r: Results; change: Change }) {
  const [target, setTarget] = useState<'url' | 'page'>(r.target), [url, setUrl] = useState(r.url ?? ''), [busy, setBusy] = useState(false), [said, setSaid] = useState<Said>(null);
  async function save() { setBusy(true); setSaid(null); const a = await change('tracking', { url, target }); setBusy(false); setSaid({ kind: a.ok ? 'ok' : 'bad', text: a.message }); if (a.ok) success(); }
  return (
    <View style={{ gap: space.m }}>
      {r.page && r.page.status !== 'off' ? <Chips label="A scan opens" value={target} onChange={setTarget} options={[{ id: 'url', label: 'My website' }, { id: 'page', label: 'My campaign page' }]} /> : null}
      {target === 'url' ? <Field label="Web address" value={url} onChangeText={setUrl} keyboardType="url" autoCapitalize="none" autoCorrect={false} placeholder="yourbusiness.ca" maxLength={500} /> : null}
      <Says said={said} />
      <Button title="Save" busy={busy} onPress={save} />
    </View>
  );
}

function Outcome({ r, change }: { r: Results; change: Change }) {
  const n = r.results, [jobs, setJobs] = useState(n.jobs === null ? '' : String(n.jobs)), [value, setValue] = useState(n.job_value_cents === null ? '' : String(n.job_value_cents / 100)), [busy, setBusy] = useState(false), [said, setSaid] = useState<Said>(null), times = returnTimes(n);
  async function save() { setBusy(true); const a = await change('outcome', { jobs, value }); setBusy(false); setSaid(a.ok ? null : { kind: 'bad', text: a.message }); if (a.ok) success(); }
  return (
    <Section title="What did it bring in?">
      <Field label="New jobs" value={jobs} onChangeText={(v) => setJobs(v.replace(/\D/g, ''))} keyboardType="number-pad" maxLength={6} />
      <Field label="Average job ($)" value={value} onChangeText={setValue} keyboardType="decimal-pad" maxLength={12} />
      <Button title="Work it out" busy={busy} onPress={save} /><Says said={said} />
      {n.earned_cents !== null ? <P>{`${money(n.earned_cents)} in work${n.paid_cents > 0 ? ` from ${money(n.paid_cents)} spent.` : '.'}${times !== null ? ` That is $${times.toLocaleString('en-CA')} back for every $1.` : ''}`}</P> : null}
    </Section>
  );
}

/** Everything a door hanger did for its advertiser, under their request (the website's results section). */
export function ResultsSection({ token, artwork }: { token: string; artwork: boolean }) {
  const { c } = useTheme(), m = useLoad(() => res.results(token), [token]), [open, setOpen] = useState(false), r = m.data;
  if (!r || r.status === 'cancelled') return null;
  const take = (x: PhoneResults | null) => { if (x) m.setData(x); };
  const change: Change = async (act, p) => { const a = await res.change(token, act, p); if (a.ok) { take(a.data.results); return { ok: true, message: a.data.message }; } return { ok: false, message: a.error }; };
  async function picture(which: 'logo' | 'photo', remove: boolean): Promise<string | null> {
    try { const file = remove ? null : await pickPicture(); if (!remove && !file) return null; const a = await sendPagePicture(token, which, file); if (!a.ok) return a.error; take(a.data.results); return null; }
    catch (e) { return e instanceof Error ? e.message : 'The picture did not go through. Try again.'; }
  }
  const paid = !['requested', 'quoted'].includes(r.status);
  return (
    <>
      {artwork ? <Section title="No artwork yet?"><P quiet>{`Make it yourself in a few minutes.${r.scan_url ? ' Your counted QR code is already on it.' : ''}`}</P><Button title="Design my hanger" onPress={() => go(`/design?request=${token}`)} /></Section> : null}
      {paid ? <Section title="Results"><Tally r={r} today={r.today} /></Section> : null}
      {r.status === 'delivered' ? <><Outcome r={r} change={change} /><Section title="Ready for the next run?"><P quiet>Same details, already filled in. You only pick the date.</P><Button title="Book the next run" onPress={() => go(`/request?again=${token}`)} /></Section></> : null}
      {r.enquiries.length ? (
        <Section title="Enquiries">{r.enquiries.map((e) => (
          <View key={e.id} style={{ gap: space.xs, paddingVertical: space.s, borderTopWidth: 1, borderColor: c.line }}>
            <Text style={{ color: c.text, fontSize: type.body, fontWeight: '700' }}>{e.name}</Text><P quiet>{dayOf(e.at)}</P>{e.message ? <P>{e.message}</P> : null}
            {e.phone ? <Button kind="quiet" title={`Call ${e.phone}`} onPress={() => { Linking.openURL(`tel:${e.phone!.replace(/[^0-9+]/g, '')}`).catch(() => undefined); }} /> : null}
            {e.email ? <Button kind="quiet" title={`Email ${e.email}`} onPress={() => { Linking.openURL(`mailto:${encodeURIComponent(e.email!)}`).catch(() => undefined); }} /> : null}
          </View>))}</Section>) : null}
      <Section title="Your QR code">
        {!r.scan_url || !r.qr_svg ? <P quiet>{ADDRESS_SOON}</P> : <>
        <View accessible accessibilityRole="image" accessibilityLabel="QR code for this request" style={{ alignSelf: 'center', backgroundColor: paper.white, borderRadius: 12, padding: space.s }}><SvgXml xml={r.qr_svg} width={168} height={168} /></View>
        <P>{`Print it on your piece and each scan is counted.${!r.url && r.page?.status !== 'live' ? ' First tell us where it should lead.' : ''}`}</P>
        <Button kind="quiet" title="Share the link" onPress={() => { Share.share({ message: r.scan_url! }).catch(() => undefined); }} />
        <FileButton title="QR code for print (PDF)" path={`/qr/${r.code}/pdf`} filename={`adrunners-qr-${r.code}.pdf`} signedIn={false} />
        <FileButton title="QR code as a picture (PNG)" path={`/qr/${r.code}/png`} filename={`adrunners-qr-${r.code}.png`} signedIn={false} /></>}
        <AddressForm key={`${r.url}${r.target}`} r={r} change={change} />
      </Section>
      {r.landing_on ? (
        <Section title="Campaign page"><P quiet>{r.page ? 'One page with your offer, your phone and a form.' : 'No website, or want one page just for this offer? Make it here.'}</P>
          <Button kind="quiet" title={open ? 'Close' : r.page ? 'Edit' : 'Make my page'} onPress={() => setOpen(!open)} />
          {open ? <PageForm r={r} send={change} picture={picture} /> : null}</Section>) : null}
    </>
  );
}
