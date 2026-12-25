import { useCallback } from 'react';
import { View } from 'react-native';
import { P } from '../../../ui';
import { space } from '../../../theme';
import type { RouteProps } from '../../registry';
import { staffApi } from '../session';
import { day, when } from '../words';
import { FILES } from './api';
import { STATE_WORD, type DocView } from './documents';
import { ActButton, ActForm, Facts, FileButton, OpsPage, Panel } from './parts';

/** /staff/documents/[id]: its steps, the reminder, withdraw, and the signed PDF. */
export function StaffDocument({ path, params }: RouteProps) {
  const id = params.id ?? '';
  const load = useCallback(() => staffApi.read<DocView>('sign_doc', { id }), [id]);
  return (
    <OpsPage path={path.split('?')[0]!} title="Document to sign" topics={['sign_docs']} load={load}>
      {(d, reload) => {
        const waits = d.state === 'sent' || d.state === 'opened';
        return (
          <View style={{ gap: space.m }}>
            <Panel title={d.title}>
              <Facts rows={[['State', STATE_WORD[d.state]], ['Number', d.number], ['Who signs', d.signer_name], ['Email', d.signer_email], ['Uploaded', when(d.created_at)], ['Sent', d.sent_at ? when(d.sent_at) : null], ['Opened', d.opened_at ? when(d.opened_at) : null], ['Signed', d.signed_at ? when(d.signed_at) : null],
                ['Withdrawn', d.withdrawn_at ? when(d.withdrawn_at) : null], ['Link works until', waits && d.expires_at ? day(d.expires_at) : null], ['Once signed', d.after_note]]} />
              {d.signed_file ? <FileButton label="Signed PDF with its certificate" path={FILES.document(d.signed_file)} filename={`${d.number}-signed.pdf`} /> : null}
              {d.state === 'draft' ? <P quiet>Finish and send this one in the staff portal on the site.</P> : null}
              {d.can_remind ? <ActButton name="sign_doc_act" p={{ id: d.id, what: 'remind' }} label="Send a reminder" onDone={reload} /> : waits ? <P quiet>They got an email today. You can remind them tomorrow.</P> : null}
            </Panel>
            {waits ? <ActForm title="Withdraw it" send="Withdraw" action="sign_doc_act" extra={{ id: d.id, what: 'withdraw' }} fields={[{ name: 'note', label: 'Why, for our own record (optional)', max: 300, hint: 'The link stops at once and shows nothing.' }]} onDone={reload} /> : null}
          </View>);
      }}
    </OpsPage>
  );
}
