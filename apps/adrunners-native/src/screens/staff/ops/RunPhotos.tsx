import { stop } from '@almash/kit/time';
import { useEffect, useState } from 'react';
import { Image, View } from 'react-native';
import { FilePicks } from '../../../FilePicks';
import { radius, space } from '../../../theme';
import { Button, Note, Said, P, Pressy, Tiles, useTheme, useWide } from '../../../ui';
import { when } from '../words';
import { FILES } from './api';
import { headers, openStaffFile, staffSource, uploadFile } from './native';
import { ActButton, Panel } from './parts';
import { photoProblem } from './util';

export interface RunPhotoSet { have: number; need: number; missing: number; open: boolean; max: number; list: Array<{ id: string; at: string; by: string | null; shared: boolean }> }

/** Delivery photos of the doors that have no route (site twin: src/features/staff/RunPhotos.tsx). */
export function RunPhotos({ runId, photos, reload }: { runId: string; photos: RunPhotoSet; reload: () => void }) {
  const { c } = useTheme(), { columns } = useWide();
  const [h, setH] = useState<Record<string, string> | null>(null), [said, setSaid] = useState<{ ok: boolean; m: string } | null>(null), [busy, setBusy] = useState('');
  useEffect(() => { headers().then(setH); }, []);
  async function remove(id: string) {
    setBusy(id); setSaid(null);
    const r = await uploadFile('/staff/ops/run-photo', { id, remove: '1' }, null, 'Photo removed.');
    setBusy(''); setSaid({ ok: r.ok, m: r.message }); if (r.ok) reload();
  }
  return (
    <Panel title={`Delivery photos: ${photos.have}`}>
      {photos.missing > 0 ? <Note kind="warn">{`${photos.missing} delivery ${photos.missing === 1 ? 'photo is' : 'photos are'} missing. Ask the distributor for them.`}</Note> : <P quiet>A route brings its own photos. Add photos here for doors that have no route.</P>}
      {photos.max > photos.have ? <FilePicks group={`run-photo:${runId}`} sender="runPhoto" args={{ run_id: runId }} mb={15} most={photos.max - photos.have} check={photoProblem} done="Photos added." onDone={reload} /> : null}
      {said ? <Said ok={said.ok}>{said.m}</Said> : null}
      {photos.list.length ? <P quiet>The advertisers see only the photos you pick. Nothing is blurred: do not pick one where a house number, a face or a licence plate can be read.</P> : null}
      <Tiles n={columns === 1 ? 2 : 3}>{photos.list.map((p) => (
        <View key={p.id} style={{ gap: space.xs }}>
          <Pressy label={`Delivery photo added ${stop(when(p.at))} Open it.`} onPress={async () => { const bad = await openStaffFile(FILES.runPhoto(p.id), 'delivery-photo.jpg'); setSaid(bad ? { ok: false, m: bad } : null); }}>
            {h ? <Image source={staffSource(FILES.runPhoto(p.id, true), h)} style={{ width: '100%', aspectRatio: 4 / 3, borderRadius: radius.inner, backgroundColor: c.surface, borderWidth: p.shared ? 3 : 0, borderColor: c.ink }} /> : null}
          </Pressy>
          <P quiet>{`${when(p.at)}${p.by ? `, by ${p.by}` : ''}`}</P>
          <ActButton label={p.shared ? 'Shown: hide it' : 'Show to advertisers'} name="run_photo_share" p={{ id: p.id, on: p.shared ? 'false' : 'true' }} onDone={reload} />
          <Button kind="quiet" title="Remove" busy={busy === p.id} onPress={() => remove(p.id)} />
        </View>))}</Tiles>
    </Panel>
  );
}
