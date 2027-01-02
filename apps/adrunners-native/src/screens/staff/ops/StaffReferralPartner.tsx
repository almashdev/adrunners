import { View } from 'react-native';
import { ADDRESS_SOON } from '../../../brand';
import { go } from '../../../nav';
import { Button, Columns, HeadBadges, P } from '../../../ui';
import { space } from '../../../theme';
import type { RouteProps } from '../../registry';
import { staffApi } from '../session';
import { day, phoneShown, when } from '../words';
import { FILES } from './api';
import { ActButton, ActForm, Facts, FileButton, Line, OpsPage, Panel, StaffBadge } from './parts';
import { centsToDollars, dollarsCents, FEE_STATE, opts, PARTNER_KINDS, partnerStatus, PAYOUT_METHOD } from './util';

interface Partner { id: string; kind: string; status: string; business_name: string; contact_name: string | null; email: string | null; phone: string | null; city: string | null
  payout_method: string; payout_email: string | null; rate_kind: 'flat' | 'percent'; flat_cents: number; rate_bp: number; code: string; source: string; signup_note: string | null; staff_note: string | null
  rate_text: string; link: string | null; has_link: boolean; created_at: string; decided_at: string | null; decided_by_name: string | null }
interface Earning { id: string; kind: 'earning' | 'clawback' | 'top_up'; status: string; base_cents: number; amount_cents: number; reason: string | null; payout_id: string | null; taken_back: boolean; booking_id: string; number: string; advertiser: string | null }
interface Payout { id: string; status: string; amount_cents: number; method: string | null; reference: string | null; paid_on: string | null; created_at: string; note: string | null; fees: number }
interface View0 { partner: Partner; earnings: Earning[]; slots_no_fee: Array<{ booking_id: string; number: string }>; payouts: Payout[] }

/** /staff/referral-partners/[id]: details, link, flyer, every fee from accruing to paid, and the payouts (prepared as a To do). */
export function StaffReferralPartner({ params }: RouteProps) {
  const id = params.id ?? '';
  return (
    <OpsPage path={`/staff/referral-partners/${id}`} title="Referral partner" topics={['leads', 'money']} load={() => staffApi.read<View0>('referral_partner', { id })}
      head={({ partner: p }) => ({ eyebrow: 'Referral partner', title: p.business_name, lead: p.rate_text, children: <HeadBadges><StaffBadge status={partnerStatus(p.status)} /></HeadBadges> })}>
      {(v, reload, me) => {
        const p = v.partner, admin = me.role === 'admin', money = admin || me.role === 'finance';
        const prepared = v.payouts.find((o) => o.status === 'prepared');
        const toPay = v.earnings.filter((e) => e.status === 'approved' && !e.payout_id).reduce((s, e) => s + e.amount_cents, 0);
        return (
          <Columns gap={space.m}>
            <Panel title="Details">
              <Facts rows={[['Kind', PARTNER_KINDS[p.kind] ?? p.kind], ['Contact', p.contact_name], ['Email', p.email], ['Phone', phoneShown(p.phone)], ['City', p.city], ['Code', p.code], ['Link', p.link ? p.link.replace(/^https?:\/\//, '') : ADDRESS_SOON], ['Rate', p.rate_text],
                ['Paid by', `${PAYOUT_METHOD[p.payout_method] ?? p.payout_method}${p.payout_email ? ` to ${p.payout_email}` : ''}`], ['Joined', `${p.source === 'signup' ? 'Signed up' : 'Added by staff'} ${when(p.created_at)}`], ['Decided', p.decided_at ? `${when(p.decided_at)}${p.decided_by_name ? ` by ${p.decided_by_name}` : ''}` : null]]} />
              {p.signup_note ? <P>{p.signup_note}</P> : null}
              {p.status === 'active' && p.link ? <FileButton label="Download the flyer with the QR code (PDF)" path={FILES.flyer(p.id)} filename={`adrunners-flyer-${p.code.toLowerCase()}.pdf`} /> : null}
            </Panel>
            <Panel title="Fees">
              {v.earnings.length === 0 ? <P quiet>No fees yet. A fee starts when a slot request with this partner's code arrives.</P> : v.earnings.map((e) => (
                <View key={e.id} style={{ gap: space.xs }}>
                  <Line sub={`${e.advertiser ?? ''} ${e.kind === 'clawback' ? 'Taken back' : e.kind === 'top_up' ? 'Added' : `on ${dollarsCents(e.base_cents)}`}. ${FEE_STATE[e.status] ?? e.status}${e.payout_id && e.status === 'approved' ? ' (in the prepared payout)' : ''}${e.taken_back ? ' (taken back)' : ''}${e.reason ? `. ${e.reason}` : ''}`}>{`${e.number}: ${dollarsCents(e.amount_cents)}`}</Line>
                  <Button kind="quiet" title="Open the slot booking" onPress={() => go(`/staff/bookings/${e.booking_id}`)} />
                  {money && e.status === 'pending_approval' ? <ActButton label="Approve" name="referral_earning_act" p={{ id: e.id, what: 'approve' }} onDone={reload} /> : null}
                  {admin && e.kind === 'earning' && ['accruing', 'pending_approval', 'approved', 'paid'].includes(e.status) && !e.taken_back ? <ActForm title="Not due" action="referral_earning_act" extra={{ id: e.id, what: 'reverse' }} send="Mark not due" fields={[{ name: 'reason', label: 'Why it is not due', max: 300 }]} onDone={reload} /> : null}
                </View>))}
              {v.slots_no_fee.length > 0 ? <P quiet>{`Credited without a fee yet: ${v.slots_no_fee.map((s) => s.number).join(', ')}.`}</P> : null}
            </Panel>
            <Panel title="Payouts">
              {v.payouts.length === 0 ? <P quiet>No payouts yet.</P> : v.payouts.map((o) => (
                <View key={o.id} style={{ gap: space.xs }}>
                  <Line sub={`${o.fees} ${o.fees === 1 ? 'fee' : 'fees'}${o.note ? `. ${o.note}` : ''}`}>{`${when(o.created_at)}: ${dollarsCents(o.amount_cents)}. ${o.status === 'paid' ? `Paid ${day(o.paid_on)} by ${PAYOUT_METHOD[o.method ?? ''] ?? o.method}${o.reference ? `, ${o.reference}` : ''}` : o.status === 'prepared' ? 'Prepared: an Admin sends it' : 'Cancelled'}`}</Line>
                  {o.status === 'prepared' && money ? <ActButton label="Cancel the payout" name="referral_payout_cancel" p={{ id: o.id }} confirm="Cancel the prepared payout." onDone={reload} /> : null}
                </View>))}
            </Panel>
            {admin && ['pending', 'active', 'paused'].includes(p.status) ? (
              <Panel title="Decide">
                {p.status === 'pending' ? <ActButton kind="primary" label="Approve and send their link" name="referral_partner_decide" p={{ id: p.id, to: 'approve' }} confirm="Approve this partner and email their private link." onDone={reload} /> : null}
                {p.status === 'pending' ? <ActForm title="Decline" action="referral_partner_decide" extra={{ id: p.id, to: 'decline' }} fields={[{ name: 'reason', label: 'Reason (in the email, optional)', max: 500 }]} onDone={reload} /> : null}
                {p.status === 'active' ? <ActButton label="Pause the code" name="referral_partner_decide" p={{ id: p.id, to: 'pause' }} confirm="Pause this partner's code." onDone={reload} /> : null}
                {p.status === 'paused' ? <ActButton kind="primary" label="Resume the code" name="referral_partner_decide" p={{ id: p.id, to: 'resume' }} onDone={reload} /> : null}
                {['active', 'paused'].includes(p.status) ? <ActButton label="Email a new private link" name="referral_partner_link" p={{ id: p.id }} confirm="Email this partner a new private link." onDone={reload} /> : null}
                {['active', 'paused'].includes(p.status) ? <ActButton label="End the partnership" name="referral_partner_decide" p={{ id: p.id, to: 'end' }} confirm="End the partnership with this partner." onDone={reload} /> : null}
              </Panel>) : null}
            {money ? (
              <Panel title="Pay">
                {prepared ? (
                  <>
                    <P>{`Prepared: send ${dollarsCents(prepared.amount_cents)} by ${PAYOUT_METHOD[p.payout_method] ?? p.payout_method}${p.payout_email ? ` to ${p.payout_email}` : ''}. The Admin To-do stays open until it is recorded.`}</P>
                    {admin ? <ActForm title="Record it as sent" action="referral_payout_paid" extra={{ id: prepared.id }} initial={{ method: p.payout_method }} onDone={reload}
                      fields={[{ name: 'method', label: 'How it was sent', kind: 'select', options: opts(PAYOUT_METHOD) }, { name: 'reference', label: 'Reference', max: 120 }, { name: 'paid_on', label: 'Date sent', kind: 'date' }]} /> : <P quiet>An Admin sends the money by hand and records it here.</P>}
                  </>
                ) : toPay > 0 ? <ActButton kind="primary" label={`Prepare a payout of ${dollarsCents(toPay)}`} name="referral_payout_prepare" p={{ id: p.id }} confirm="An Admin gets a To-do to send it. Nothing is sent by the site." onDone={reload} /> : <P quiet>Nothing approved to pay.</P>}
              </Panel>) : null}
            {admin || me.role === 'sales' ? (
              <Panel title="Edit">
                <ActForm title="Change the details" send="Save" action="referral_partner_save" extra={{ id: p.id }} onDone={reload}
                  initial={{ kind: p.kind, business_name: p.business_name, contact_name: p.contact_name ?? '', email: p.email ?? '', phone: p.phone ?? '', city: p.city ?? '', payout_method: p.payout_method, payout_email: p.payout_email ?? '', rate_kind: p.rate_kind, flat: centsToDollars(p.flat_cents), percent: String(p.rate_bp / 100), staff_note: p.staff_note ?? '' }}
                  fields={[{ name: 'kind', label: 'Kind', kind: 'select', options: opts(PARTNER_KINDS) }, { name: 'business_name', label: 'Business name', max: 120 }, { name: 'contact_name', label: 'Contact name', max: 120 }, { name: 'email', label: 'Email', kind: 'email', max: 200 },
                    { name: 'phone', label: 'Phone', kind: 'phone', max: 40 }, { name: 'city', label: 'City', kind: 'city', max: 80 },
                    ...(admin ? [{ name: 'payout_method', label: 'Paid by', kind: 'select' as const, options: opts(PAYOUT_METHOD) }, { name: 'payout_email', label: 'e-Transfer email', kind: 'email' as const, max: 200 },
                      { name: 'rate_kind', label: 'Rate', kind: 'select' as const, options: [{ value: 'flat', label: 'A flat fee per slot' }, { value: 'percent', label: 'A share of the slot price' }] },
                      { name: 'flat', label: 'Flat fee, dollars', kind: 'money' as const }, { name: 'percent', label: 'Share, percent', kind: 'number' as const }] : []),
                    { name: 'staff_note', label: 'Staff note', kind: 'textarea', max: 2000 }]} />
                {admin ? <P quiet>A new rate counts for new slots. A slot keeps the rate it was credited at.</P> : null}
              </Panel>) : null}
          </Columns>);
      }}
    </OpsPage>
  );
}
