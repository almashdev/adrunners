import { useEffect, useState } from 'react';
import { Image, View } from 'react-native';
import { Note, P, Pressy, useTheme } from '../../ui';
import { radius, space } from '../../theme';
import { Dots } from '../Dots';
import type { Delivery } from './api';
import { acct, KV, Section } from './controls';
import { FileButton } from './parts';
import { openFile, publicSource } from './native';
import { spanWords } from './util';

/** The advertiser's proof of delivery (site: src/features/routes/DeliveryProof.tsx): doors, neighbourhoods, dates, dots, the photos staff picked and the PDF. */
export function DeliveryProof({ token, delivered }: { token: string; delivered: boolean }) {
  const { c } = useTheme();
  const [d, setD] = useState<Delivery | null | undefined>(undefined), [bad, setBad] = useState<string | null>(null);
  useEffect(() => { let on = true; acct.delivery(token).then((r) => { if (on) setD(r.ok ? r.data : null); }); return () => { on = false; }; }, [token]);
  if (d === undefined) return null;
  if (!d) return delivered ? <Section title="Delivery proof"><P quiet>Our team is checking the doors and photos of this run. They show here once confirmed.</P></Section> : null;
  const n = (v: number) => v.toLocaleString('en-CA'), at = `/my-request/${encodeURIComponent(token)}/delivery`;
  return (
    <Section title="Delivery proof">
      <View style={{ gap: space.m }}>
        <P>{`${n(d.doors)} doors confirmed so far, ${spanWords(d.first_on, d.last_on)}.`}</P>
        <View>
          {d.hoods.map((h) => <KV key={h.hood} k={h.hood} v={`${n(h.doors)} doors, ${spanWords(h.first_on, h.last_on)}`} />)}
          {d.other_doors > 0 ? <KV k={d.hoods.length ? 'Rest of the area' : d.area ?? 'Area'} v={`${n(d.other_doors)} doors`} /> : null}
          {d.photo_count > 0 ? <KV k="Photos on file" v={n(d.photo_count)} /> : null}
        </View>
        {d.points.length ? <><Dots points={d.points} label={`${d.points.length} places where photos were taken on this run`} /><P quiet>Where photos were taken, rounded to about 100 metres. North is up.</P></> : null}
        {d.photos.length ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>{d.photos.map((p) => (
            <Pressy key={p.id} label={`Delivery photo, ${p.hood}, ${spanWords(p.on, p.on)}. Open it.`} onPress={async () => setBad(await openFile(`${at}/photo/${p.id}`, `${d.number}-photo.jpg`, false))}>
              <Image source={publicSource(`${at}/photo/${p.id}?s=1`)} style={{ width: 100, height: 100, borderRadius: radius.inner, backgroundColor: c.surface }} /></Pressy>))}</View>) : null}
        {bad ? <Note kind="bad">{bad}</Note> : null}
        <FileButton title="Delivery report (PDF)" path={`${at}/report`} filename={`${d.number}-delivery.pdf`} signedIn={false} />
      </View>
    </Section>
  );
}
