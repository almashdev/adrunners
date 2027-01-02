import { View } from 'react-native';
import { stop } from '@almash/kit/time';
import { Fold, P } from '../../../ui';
import { space } from '../../../theme';
import type { FieldSpec } from '../form';
import { day, when } from '../words';
import { FILES } from './api';
import { ActForm, FileButton, Line, Panel } from './parts';

export interface DocsData { kinds: Array<{ id: string; name: string; hint: string | null; needs_end: boolean; active: boolean }>;
  docs: Array<{ id: string; kind: string; needs_end: boolean; status: string; ends_on: string | null; ended: boolean; reason: string | null; created_at: string; pdf: boolean; decided_at: string | null; decided_by: string | null; opened: number }> }
const WORD: Record<string, string> = { waiting: 'To check', approved: 'Approved', returned: 'Sent back', replaced: 'Replaced' };
const KIND: FieldSpec[] = [{ name: 'name', label: 'Name', required: true, max: 60 }, { name: 'hint', label: 'What to send', max: 300 }, { name: 'needs_end', label: 'It ends on a day: ask for it', kind: 'switch' }];

/** What a distributor sent us (the site's Documents panel): open it, then approve it or send it back. The one a To do names comes first. */
export function DistributorDocs({ d, docId, reload }: { d: DocsData; docId?: string; reload: () => void }) {
  const docs = docId ? [...d.docs].sort((a, b) => Number(b.id === docId) - Number(a.id === docId)) : d.docs;
  return (
    <Panel title="Documents">
      {docs.length === 0 ? <P quiet>Nothing sent yet. They send it from their private page or the app.</P> : docs.map((x) => (
        <View key={x.id} style={{ gap: space.s }}>
          <Line sub={`Sent ${stop(when(x.created_at))}${x.ends_on ? ` ${x.ended ? 'Ended' : 'Ends'} ${day(x.ends_on)}.` : ''}${x.status === 'returned' ? ` ${x.reason}` : ''}${x.decided_by ? ` Answered by ${x.decided_by}, ${stop(when(x.decided_at))}` : ''}${x.opened ? ` Opened ${x.opened} ${x.opened === 1 ? 'time' : 'times'} by our team.` : ''}`}>{`${x.kind}: ${WORD[x.status] ?? x.status}`}</Line>
          <FileButton label="Open the file" path={FILES.distributorDocument(x.id)} filename={`document.${x.pdf ? 'pdf' : 'jpg'}`} />
          {x.status === 'waiting' ? (
            <>
              <ActForm title="Approve it" send="Approve" action="distributor_doc_act" extra={{ id: x.id, what: 'approve' }} initial={{ ends_on: x.ends_on ?? '' }} open={x.id === docId} onDone={reload}
                fields={x.needs_end ? [{ name: 'ends_on', label: 'It ends on, as the document says', kind: 'date', required: true }] : []} />
              <ActForm title="Send it back" action="distributor_doc_act" extra={{ id: x.id, what: 'return' }} onDone={reload} fields={[{ name: 'reason', label: 'What is missing (they read it)', required: true, max: 500 }]} />
            </>) : null}
        </View>))}
      <Fold title={`Documents we ask for (${d.kinds.filter((k) => k.active).length})`}>
        <P quiet>The list counts for every distributor. Never ask for an ID number.</P>
        {d.kinds.map((k) => <ActForm key={k.id} title={k.active ? k.name : `${k.name} (hidden)`} send="Save" action="distributor_doc_kind_save" extra={{ id: k.id }} onDone={reload}
          initial={{ name: k.name, hint: k.hint ?? '', needs_end: String(k.needs_end), active: String(k.active) }} fields={[...KIND, { name: 'active', label: 'On the list', kind: 'switch' }]} />)}
        <ActForm title="Add a document" action="distributor_doc_kind_save" fields={KIND} onDone={reload} />
      </Fold>
    </Panel>
  );
}
