import { useCallback } from 'react';
import { View } from 'react-native';
import { go } from '../../../nav';
import { Button, Empty, P } from '../../../ui';
import { space } from '../../../theme';
import type { RouteProps } from '../../registry';
import { staffApi } from '../session';
import { STATE_WORD, type DocRow } from './documents';
import { Facts, OpsPage, Panel, Rows } from './parts';

/** /staff/documents: every document to sign with its state. A new one is uploaded and checked on the site. */
export function StaffDocuments({ path }: RouteProps) {
  const load = useCallback(() => staffApi.read<DocRow[]>('sign_docs'), []);
  return (
    <OpsPage path={path.split('?')[0]!} title="Documents to sign" sub="A PDF sent to one or more people to fill in and sign." topics={['sign_docs']} load={load}>
      {(rows) => (
        <View style={{ gap: space.m }}>
          <P quiet>To send a new one, open the staff portal in your browser: the places are put on the pages there.</P>
          {rows.length === 0 ? <Empty title="No documents yet" body="They show here once one is uploaded on the site." /> : <Rows rows={rows} empty="" render={(d) => (
            <Panel title={d.title}>
              <Facts rows={[['State', STATE_WORD[d.state]], ['Who signs', d.signers.map((s) => s.name).join(', ')], ['Signed so far', d.signers.length > 1 ? `${d.signers.filter((s) => s.signed_at).length} of ${d.signers.length}` : null], ['Number', d.number]]} />
              <Button kind="quiet" title="Open the document" onPress={() => go(`/staff/documents/${d.id}`)} />
            </Panel>)} />}
        </View>)}
    </OpsPage>
  );
}
