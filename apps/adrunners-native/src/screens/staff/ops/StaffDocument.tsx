import { useCallback } from 'react';
import { View } from 'react-native';
import { P } from '../../../ui';
import { space } from '../../../theme';
import type { RouteProps } from '../../registry';
import { staffApi } from '../session';
import { day, when } from '../words';
import { FILES } from './api';
import { partyWord, STATE_WORD, type DocView } from './documents';
import { ActButton, ActForm, Facts, FileButton, OpsPage, Panel } from './parts';

/** /staff/documents/[id]: its steps, who signed, the reminder, withdraw, and the signed PDF. */
export function StaffDocument({ path, params }: RouteProps) {
  const id = params.id ?? '';
  const load = useCallback(() => staffApi.read<DocView>('sign_doc', { id }), [id]);
  return (
    <OpsPage path={path.split('?')[0]!} title="Document to sign" topics={['sign_docs']} load={load}>
      {(d, reload) => {
        const waits = d.state === 'sent' || d.state === 'opened' || d.state === 'part' || d.state === 'expired';
        return (
          <View style={{ gap: space.m }}>
            <Panel title={d.title}>
              <Facts rows={[['State', STATE_WORD[d.state]], ['Number', d.number], ['Uploaded', when(d.created_at)], ['Sent', d.sent_at ? when(d.sent_at) : null], ['Signed', d.signed_at ? when(d.signed_at) : null],
                ['Withdrawn', d.withdrawn_at ? when(d.withdrawn_at) : null], ['Once signed', d.after_note]]} />
              {d.filed ? <FileButton label="Signed PDF with its certificate" path={FILES.document(d.id)} filename={`${d.number}-signed.pdf`} /> : d.state === 'signed' ? <P quiet>The signed PDF is being made. It shows here in a minute.</P> : null}
              {d.state === 'draft' ? <P quiet>Finish and send this one in the staff portal on the site.</P> : null}
            </Panel>
            {d.signers.map((s) => (
              <Panel key={s.id} title={s.name}>
                <Facts rows={[['They are', partyWord(s.party_kind)], ['Email', s.email], ['Opened', s.opened_at ? when(s.opened_at) : null], ['Signed', s.signed_at ? when(s.signed_at) : null],
                  [s.ended ? 'The link ended' : 'Link works until', waits && !s.signed_at && s.link_until ? day(s.link_until) : null]]} />
                {s.can_remind ? <ActButton name="sign_doc_act" p={{ id: d.id, what: 'remind', signer: s.id }} label="Send a reminder" onDone={reload} /> : waits && !s.signed_at ? <P quiet>They got an email today. You can remind them tomorrow.</P> : null}
              </Panel>))}
            {waits ? <ActForm title="Withdraw it" send="Withdraw" action="sign_doc_act" extra={{ id: d.id, what: 'withdraw' }} fields={[{ name: 'note', label: d.any_signed ? 'Why (those who signed are told)' : 'Why, for our own record (optional)', max: 300, hint: 'The links stop at once and show nothing.' }]} onDone={reload} /> : null}
          </View>);
      }}
    </OpsPage>
  );
}
