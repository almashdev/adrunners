import { useState } from 'react';
import { Button, Field, Note, P } from '../../../ui';
import { FilePicks } from '../../../FilePicks';
import { uploads } from '../../../uploads';
import { uploadFile } from './native';
import { Panel } from './parts';
import { mapProblem } from './util';

/** Settings, Areas: upload, replace or take off an area's coverage map (a PNG, a JPEG or a PDF, up to 15 MB). The server reads the real type from the bytes. */
export function AreaMap({ areaId, name, hasMap, label, onDone }: { areaId: string; name: string; hasMap: boolean; label: string | null; onDone: () => void }) {
  const [caption, setCaption] = useState(label ?? '');
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<{ ok: boolean; m: string } | null>(null);
  const group = `area-map:${areaId}`;
  async function remove() {
    uploads.clear(group);   // a map still on its way does not come back after it was taken off
    setBusy(true); setSaid(null);
    const r = await uploadFile('/staff/ops/area-map', { area_id: areaId, remove: '1' }, null, 'Map taken off the area page.');
    setBusy(false); setSaid({ ok: r.ok, m: r.message }); if (r.ok) onDone();
  }
  return (
    <Panel title={`${name}: coverage map`}>
      <P quiet>{`${hasMap ? 'A map shows on the area page. A new file replaces it.' : 'None yet.'} PNG, JPEG or PDF, up to 15 MB. The caption goes with the file.`}</P>
      <Field label="Caption" value={caption} onChangeText={setCaption} maxLength={120} placeholder={`Streets our ${name} runs cover`} />
      <FilePicks group={group} sender="areaMap" args={{ area_id: areaId, label: caption }} mb={15} most={1} check={mapProblem} camera={false} done="Map saved. It shows on the area page now." onDone={() => { setSaid(null); onDone(); }} />
      {hasMap ? <Button kind="quiet" title="Take off" busy={busy} onPress={remove} /> : null}
      {said ? <Note kind={said.ok ? 'ok' : 'bad'}>{said.m}</Note> : null}
    </Panel>
  );
}
