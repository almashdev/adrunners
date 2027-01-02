import { useEffect, useState } from 'react';
import { Image, View } from 'react-native';
import { useUploads } from '@almash/kit/uploads';
import { FileLine } from '../../FilePicks';
import { sendFiles, uploads, useSaved } from '../../uploads';
import { pickPicture } from './native';
import { siteUrl } from '../../brand';
import { go } from '../../nav';
import { Button, Field, Note, P, Pressy, success, useTheme } from '../../ui';
import { HIT, space } from '../../theme';
import { Says, type Said } from '../account/controls';
import { COLOURS, PAGE_STATE, type Results } from './model';

/** Where a picture of the page goes (the queue's sender and its ids), how to take one off, and what to read again when one arrived. */
export interface PagePictures { sender: string; args: Record<string, string>; remove: (which: 'logo' | 'photo') => Promise<string | null>; arrived: () => void }
type Send = (act: string, p: Record<string, unknown>) => Promise<{ ok: true; message: string } | { ok: false; message: string }>;
/** The campaign page as a simple form. The same words, limits and one-time check as the editor on the website. */
export function PageForm({ r, send, picture, staff = false }: { r: Results; send: Send; picture?: PagePictures; staff?: boolean }) {
  // the logo and the photo go behind the person: the words can be typed and saved meanwhile
  useUploads(uploads);
  const logo = `page-logo:${r.code}`, photo = `page-photo:${r.code}`, group = { logo, photo }, sending = uploads.unsent(logo) + uploads.unsent(photo);
  useEffect(() => { const a = uploads.show(logo), b = uploads.show(photo); return () => { a(); b(); }; }, [logo, photo]);
  useSaved(logo, () => { success(); picture?.arrived(); });
  useSaved(photo, () => { success(); picture?.arrived(); });
  const p = r.page, { c } = useTheme();
  const [f, setF] = useState({ business: p?.business ?? r.contact.business ?? '', headline: p?.headline ?? '', offer: p?.offer ?? '', points: (p?.points ?? []).join('\n'), offer_code: p?.offer_code ?? '', hours: p?.hours ?? '', phone: (p ? p.phone : r.contact.phone) ?? '',
    address: p?.address ?? '', colour: p?.colour ?? COLOURS[0]!, notify_email: (p ? p.notify_email : r.contact.email) ?? '', ends_on: p?.ends_on ?? '' });
  const [busy, setBusy] = useState(''), [said, setSaid] = useState<Said>(null), [note, setNote] = useState('');
  const set = (k: keyof typeof f) => (v: string) => setF((x) => ({ ...x, [k]: v }));
  async function run(act: string, extra?: Record<string, unknown>) {
    setBusy(act); setSaid(null);
    const a = await send(act, extra ?? { ...f, points: f.points.split('\n').map((x) => x.trim()).filter(Boolean).slice(0, 5), ...(act === 'page_publish' ? { pictures: `${p?.logo ?? ''}|${p?.photo ?? ''}` } : {}) });
    setBusy(''); setSaid({ kind: a.ok ? 'ok' : 'bad', text: a.message }); if (a.ok) success();
  }
  async function pic(which: 'logo' | 'photo', remove = false) {
    setBusy(which); setSaid(null);
    try {
      if (remove) { uploads.clear(group[which]); const bad = await picture!.remove(which); if (bad) setSaid({ kind: 'bad', text: bad }); }
      else {
        const file = await pickPicture();
        const bad = file ? await sendFiles([file], { group: group[which], sender: picture!.sender, args: { ...picture!.args, which }, mb: 6, keep: false }) : null;
        if (bad) setSaid({ kind: 'bad', text: bad });
      }
    } catch (e) { setSaid({ kind: 'bad', text: e instanceof Error ? e.message : 'The picture did not go through. Try again.' }); }
    setBusy('');
  }
  const live = p?.status === 'live', many = { multiline: true, style: { minHeight: 88, textAlignVertical: 'top' as const } };
  return (
    <View style={{ gap: space.m }}>
      {p ? <P>{p.ended && live ? 'Ended' : PAGE_STATE[p.status]}</P> : null}
      {live && !p.ended ? <Button kind="quiet" title="See the page" onPress={() => go(`/c/${p.slug}`)} /> : null}
      {p?.staff_note ? <Note kind="warn">{`Please change: ${p.staff_note}`}</Note> : null}
      <Field label="Headline" value={f.headline} onChangeText={set('headline')} maxLength={90} />
      <Field label="Your offer" value={f.offer} onChangeText={set('offer')} maxLength={240} {...many} />
      <Field label="A few points, one on each line (optional)" value={f.points} onChangeText={set('points')} maxLength={460} {...many} />
      <Field label="Phone" value={f.phone} onChangeText={set('phone')} keyboardType="phone-pad" maxLength={32} />
      <Field label="Offer code (optional)" value={f.offer_code} onChangeText={set('offer_code')} autoCapitalize="characters" maxLength={24} />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }} accessibilityRole="radiogroup" accessibilityLabel="Colour">
        {COLOURS.map((x) => <Pressy key={x} label={`Colour ${x}${f.colour.toLowerCase() === x.toLowerCase() ? ', selected' : ''}`} onPress={() => set('colour')(x)}><View style={{ width: HIT, height: HIT, borderRadius: HIT / 2, backgroundColor: x, borderWidth: f.colour.toLowerCase() === x.toLowerCase() ? 4 : 1, borderColor: f.colour.toLowerCase() === x.toLowerCase() ? c.text : c.line }} /></Pressy>)}
      </View>
      {picture ? (['logo', 'photo'] as const).map((w) => (
        <View key={w} style={{ gap: space.s }}>
          {p?.[w] ? <Image source={{ uri: siteUrl(`/c/${p.slug}/${p[w]}`) }} style={{ width: '100%', height: w === 'logo' ? 72 : 160 }} resizeMode={w === 'logo' ? 'contain' : 'cover'} accessibilityLabel={w === 'logo' ? 'Your logo' : 'Your photo'} /> : null}
          <Button kind="quiet" title={`${p?.[w] ? 'Change' : 'Add'} the ${w}`} busy={busy === w} disabled={!!busy || uploads.group(group[w]).length > 0} onPress={() => pic(w)} />
          {uploads.group(group[w]).map((j) => <FileLine key={j.id} job={j} n={1} />)}
          {p?.[w] ? <Button kind="quiet" title={`Remove the ${w}`} disabled={!!busy} onPress={() => pic(w, true)} /> : null}
        </View>)) : null}
      <Field label="Business name" value={f.business} onChangeText={set('business')} maxLength={80} />
      <Field label="Opening hours (optional)" value={f.hours} onChangeText={set('hours')} maxLength={300} {...many} />
      <Field label="Address (optional)" value={f.address} onChangeText={set('address')} maxLength={160} />
      <Field label="Send enquiries to" value={f.notify_email} onChangeText={set('notify_email')} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} maxLength={254} />
      <Field label="Last day of the offer (optional), for example 2027-03-31" value={f.ends_on} onChangeText={set('ends_on')} keyboardType="numbers-and-punctuation" maxLength={10} />
      <Says said={said} />
      {live && !staff ? <Button title="Save changes" busy={busy === 'page_save'} disabled={!!busy} onPress={() => run('page_save')} /> : (<>
        <Button title={staff ? (live ? (p?.waiting ? 'Approve the changes' : 'Save and keep live') : 'Approve and publish') : p?.status === 'review' ? 'Send again' : 'Publish'} busy={busy === 'page_publish'} disabled={!!busy || sending > 0} onPress={() => run('page_publish')} />
        {sending > 0 ? <P quiet>Publish opens when your picture has arrived.</P> : null}
        <Button kind="quiet" title="Save draft" busy={busy === 'page_save'} disabled={!!busy} onPress={() => run('page_save')} /></>)}
      {live || p?.status === 'review' ? <Button kind="quiet" title="Take it down" busy={busy === 'page_off'} disabled={!!busy} onPress={() => run('page_off', {})} /> : null}
      {staff ? null : <P quiet>{p?.waiting ? 'We are checking your last change. Until then your page stays as it was.' : 'We check each page before it goes live, and each change after that. A live page stays as it was until then.'}</P>}
      {staff && p && p.status !== 'draft' ? (<>
        <Field label="Send it back with a note" value={note} onChangeText={setNote} maxLength={500} />
        <Button kind="quiet" title="Send back" busy={busy === 'page_back'} disabled={!!busy || note.trim().length < 3} onPress={() => run('page_back', { note })} /></>) : null}
    </View>
  );
}
