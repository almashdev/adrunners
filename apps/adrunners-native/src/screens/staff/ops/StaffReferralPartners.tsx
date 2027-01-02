import { useCallback } from 'react';
import { View } from 'react-native';
import { go } from '../../../nav';
import { Card, Columns, P } from '../../../ui';
import { space } from '../../../theme';
import type { RouteProps } from '../../registry';
import { staffApi } from '../session';
import { when } from '../words';
import { ActForm, Line, OpsPage, Panel, Rows, StaffBadge } from './parts';
import { centsToDollars, dollarsCents, opts, PARTNER_KINDS, partnerStatus, PAYOUT_METHOD } from './util';

interface Row { id: string; created_at: string; kind: string; status: string; business_name: string; contact_name: string | null; city: string | null; code: string; source: string; rate_text: string; slots: number; to_approve_cents: number; owed_cents: number; paid_cents: number }
interface List { pending: number; to_approve_cents: number; owed_cents: number; defaults: { flat_cents: number; rate_bp: number }; rows: Row[] }

/** /staff/referral-partners: businesses that send us advertisers. Sales adds, an Admin approves and sets the rate. */
export function StaffReferralPartners({ path }: RouteProps) {
  const load = useCallback(() => staffApi.read<List>('referral_partners'), []);
  return (
    <OpsPage path={path.split('?')[0]!} title="Referral partners" topics={['leads', 'money']} load={load}>
      {(d, reload, me) => (
        <Columns gap={space.m}>
          <P quiet>{`${d.pending} waiting for approval. Fees waiting for approval: ${dollarsCents(d.to_approve_cents)}. Approved, to pay: ${dollarsCents(d.owed_cents)}.`}</P>
          <Rows rows={d.rows} empty="No referral partners yet. Businesses sign up on the Referral program page, or add one here." render={(r) => (
            <Card opens label={`Open ${r.business_name}`} onPress={() => go(`/staff/referral-partners/${r.id}`)}>
              <View style={{ gap: space.s }}>
                <Line sub={`${PARTNER_KINDS[r.kind] ?? r.kind}${r.city ? `, ${r.city}` : ''}. ${r.source === 'signup' ? 'Signed up' : 'Added by staff'} ${when(r.created_at).replace(/\.$/, '')}. Code ${r.code}, ${r.rate_text}. Slots ${r.slots}.${r.to_approve_cents ? ` To approve ${dollarsCents(r.to_approve_cents)}.` : ''}${r.owed_cents ? ` Owed ${dollarsCents(r.owed_cents)}.` : ''} Paid ${dollarsCents(r.paid_cents)}`}>{r.business_name}</Line>
                <View style={{ flexDirection: 'row' }}><StaffBadge status={partnerStatus(r.status)} /></View>
              </View>
            </Card>)} />
          {me.role !== 'finance' ? (
            <Panel title="Add a partner">
              <ActForm title="Add the partner" action="referral_partner_save" onDone={reload} initial={{ kind: 'business', payout_method: 'etransfer', ...(me.role === 'admin' ? { flat: centsToDollars(d.defaults.flat_cents) } : {}) }}
                fields={[{ name: 'kind', label: 'Kind', kind: 'select', options: opts(PARTNER_KINDS) }, { name: 'business_name', label: 'Business name', required: true, max: 120 }, { name: 'contact_name', label: 'Contact name', max: 120 },
                  { name: 'email', label: 'Email (their link goes here)', kind: 'email', max: 200 }, { name: 'phone', label: 'Phone', kind: 'phone', max: 40 }, { name: 'city', label: 'City', kind: 'city', max: 80 },
                  { name: 'payout_method', label: 'Paid by', kind: 'select', options: opts(PAYOUT_METHOD) }, ...(me.role === 'admin' ? [{ name: 'flat', label: 'Fee per slot, dollars', kind: 'money' as const }] : [])]} />
              <P quiet>{me.role === 'admin' ? 'An Admin adds the partner as active and they get their link by email at once.' : 'The partner waits for an Admin to approve them and set the rate.'}</P>
            </Panel>) : null}
        </Columns>)}
    </OpsPage>
  );
}
