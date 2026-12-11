import { useState } from 'react';
import { View } from 'react-native';
import { Button, Field, Note, P } from '../../../ui';
import { space } from '../../../theme';
import { pickArtwork, uploadFile } from './native';
import { Panel } from './parts';
import { mapProblem } from './util';

/** Settings, Areas: upload, replace or take off an area's coverage map (a PNG, a JPEG or a PDF, up to 15 MB). The server reads the real type from the bytes. */
export function AreaMap({ areaId, name, hasMap, label, onDone }: { areaId: string; name: string; hasMap: boolean; label: string | null; onDone: () => void }) {
  const [caption, setCaption] = useState(label ?? '');
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<{ ok: boolean; m: string } | null>(null);
  async function send(from: 'library' | 'files') {
    setSaid(null);
    try {
      const f = await pickArtwork(from);
      if (!f) return;
      const bad = mapProblem(f.type, f.size);
      if (bad) { setSaid({ ok: false, m: bad }); return; }
      setBusy(true);
      const r = await uploadFile('/staff/ops/area-map', { area_id: areaId, label: caption }, f, 'Map saved. It shows on the area page now.');
      setBusy(false); setSaid({ ok: r.ok, m: r.message }); if (r.ok) onDone();
    } catch (e) { setBusy(false); setSaid({ ok: false, m: e instanceof Error ? e.message : 'That did not finish. Try again.' }); }
  }
  async function remove() {
    setBusy(true);
    const r = await uploadFile('/staff/ops/area-map', { area_id: areaId, remove: '1' }, null, 'Map taken off the area page.');
    setBusy(false); setSaid({ ok: r.ok, m: r.message }); if (r.ok) onDone();
  }
  return (
    <Panel title={`${name}: coverage map`}>
      <P quiet>{`${hasMap ? 'A map shows on the area page. A new file replaces it.' : 'None yet.'} PNG, JPEG or PDF, up to 15 MB.`}</P>
      <Field label="Caption" value={caption} onChangeText={setCaption} maxLength={120} placeholder={`Streets our ${name} runs cover`} />
      <View style={{ gap: space.s }}>
        <Button kind="quiet" title="Choose a map from photos" busy={busy} onPress={() => send('library')} />
        <Button kind="quiet" title="Choose a PDF or image from Files" busy={busy} onPress={() => send('files')} />
        {hasMap ? <Button kind="quiet" title="Take off" busy={busy} onPress={remove} /> : null}
      </View>
      {said ? <Note kind={said.ok ? 'ok' : 'bad'}>{said.m}</Note> : null}
    </Panel>
  );
}
