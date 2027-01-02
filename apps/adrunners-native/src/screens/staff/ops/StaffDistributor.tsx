import { View } from 'react-native';
import { actionWords, fillScript, progressWords, waitsOn, type Track } from '@almash/kit/steps';
import { Columns, HeadBadges, Note, P } from '../../../ui';
import { space } from '../../../theme';
import type { RouteProps } from '../../registry';
import { staffApi } from '../session';
import { queryOf } from '../sales/sales';
import { day, phoneShown, when } from '../words';
import { ActButton, ActForm, Facts, Line, OpsPage, Panel, StaffBadge } from './parts';
import { DataCheckCard } from './StaffDataChecks';
import { DistributorDocs, type DocsData } from './DistributorDocs';
import { AWX_RETRY, AWX_STOPPED, AWX_TRIED, awxWord, centsToDollars, DROP_WORD, dollarsCents, opts, PAYOUT_METHOD } from './util';

interface Distributor { id: string; name: string; email: string | null; phone: string | null; status: string; rate_per_1000_cents: number; next_rate_cents?: number | null; next_rate_on?: string | null; payout_method: string; payout_email: string | null; note: string | null; has_link: boolean; first_choice?: boolean; created_at: string }
interface Drop { id: string; drop_on: string; doors: number; rate_per_1000_cents: number; amount_cents: number; proof: string; status: string; payout_id: string | null; void_reason: string | null
  run_date: string | null; area: string | null; recorded_by: string | null; recorded_by_name: string | null; confirmed_by_name: string | null }
interface Payout { id: string; status: string; amount_cents: number; first_drop_on: string; last_drop_on: string; method: string | null; reference: string | null; paid_on: string | null; note: string | null; created_at: string; drops: number; doors: number }
interface TipShare { on: string; area: string | null; run_date: string | null; amount_cents: number; status: string }
interface View0 { distributor: Distributor; drops: Drop[]; payouts: Payout[]; tips?: TipShare[]; tips_owed_cents?: number; data_checks?: unknown; steps?: Track | null; documents?: DocsData }
interface BankView { on: boolean; bank: { id: string; holder: string; institution_no: string; transit_no: string; last4: string; verified: boolean } | null; airwallex: Record<string, { status: string; approved: boolean; tried?: boolean; stopped?: boolean; ref?: string | null; error: string | null }> }

/** /staff/distributors/[id]: drops from recorded to paid, payouts (prepared as a To do, an Admin sends), bank and the statement link. */
export function StaffDistributor({ params, path }: RouteProps) {
  const id = params.id ?? '';
  const load = async () => {
    const [v, bv] = await Promise.all([staffApi.read<View0>('distributor', { id }), staffApi.read<BankView>('distributor_bank', { id })]);
    return v.ok ? { ok: true as const, data: { v: v.data, bv: bv.ok ? bv.data : null } } : v;
  };
  return (
    <OpsPage path={`/staff/distributors/${id}`} title="Distributor" topics={['runs', 'money']} load={load}
      head={({ v }) => ({ eyebrow: 'Distributor', title: v.distributor.name, lead: `${dollarsCents(v.distributor.rate_per_1000_cents)} per 1,000 doors`, children: <HeadBadges><StaffBadge status={v.distributor.status === 'active' ? 'approved' : v.distributor.status} /></HeadBadges> })}>
      {({ v, bv }, reload, me) => <Body v={v} bv={bv} reload={reload} role={me.role} myId={me.id} docId={queryOf(path).doc} />}
    </OpsPage>
  );
}
function Body({ v, bv, reload, role, myId, docId }: { docId?: string; v: View0; bv: BankView | null; reload: () => void; role: string; myId: string }) {
  const d = v.distributor;
  const admin = role === 'admin', money = admin || role === 'finance', ops = admin || role === 'ops';
  const prepared = v.payouts.find((o) => o.status === 'prepared');
  const awx = prepared ? bv?.airwallex[prepared.id] : undefined, tried = !!awx?.tried, stopped = !!awx?.stopped, retry = tried && awx?.status === 'pending' && awx.approved && !!bv?.on;
  const toPay = v.drops.filter((x) => x.status === 'confirmed' && !x.payout_id).reduce((s, x) => s + x.amount_cents, 0) + (prepared ? 0 : v.tips_owed_cents ?? 0);
  return (
    <Columns gap={space.m}>
      <DataCheckCard issues={v.data_checks} subject="distributor" id={d.id} canRemind={!!(d.email || d.payout_email)} reload={reload} />
      <Panel title="Reach and pay them">
        <Facts rows={[['Email', d.email], ['Phone', phoneShown(d.phone)], ['Rate', `${dollarsCents(d.rate_per_1000_cents)} per 1,000 doors`], ['Paid by', `${PAYOUT_METHOD[d.payout_method] ?? d.payout_method}${d.payout_email ? ` to ${d.payout_email}` : ''}`], ['Statement link', d.has_link ? 'Sent' : 'Not sent yet'], ['Added', when(d.created_at)]]} />
        {d.note ? <P>{d.note}</P> : null}
      </Panel>
      {v.steps?.stage ? <Started t={v.steps} d={d} may={ops} reload={reload} /> : null}
      {admin && (d.status === 'active' || d.first_choice) ? (
        <Panel title="First choice">
          <P quiet>{!d.first_choice ? 'Each route nobody has is then offered to them first, about 15 minutes after it is saved, the open ones of today too. You can still pick somebody else on a route.' : d.status === 'active' ? 'Each route nobody has is offered to them. A route you give to somebody else stays theirs.' : 'They are the first choice, but get no routes until they are active again.'}</P>
          <ActButton label={d.first_choice ? 'No first choice' : 'Make them the first choice'} name="distributor_first" p={{ id: d.id, on: d.first_choice ? 'false' : 'true' }} onDone={reload} />
        </Panel>) : null}
      {ops && v.documents ? <DistributorDocs d={v.documents} docId={docId} reload={reload} /> : null}
      <Panel title="Drops">
        {v.drops.length === 0 ? <P quiet>No drops yet. Record one on the Distributors page.</P> : v.drops.map((x) => (
          <View key={x.id} style={{ gap: space.xs, paddingVertical: space.xs }}>
            <Line sub={`${x.area ? `Run ${x.run_date ? day(x.run_date) : 'not set'}, ${x.area}. ` : ''}${x.proof}. At ${dollarsCents(x.rate_per_1000_cents)} per 1,000. ${x.recorded_by_name ? `Recorded by ${x.recorded_by_name}` : ''}${x.confirmed_by_name ? `, confirmed by ${x.confirmed_by_name}` : ''}${x.void_reason ? `. ${x.void_reason}` : ''}`}>
              {`${day(x.drop_on)}: ${x.doors.toLocaleString('en-CA')} doors, ${dollarsCents(x.amount_cents)}. ${DROP_WORD[x.status] ?? x.status}${x.payout_id && x.status === 'confirmed' ? ' (in the prepared payout)' : ''}`}</Line>
            {ops && x.status === 'recorded' && (admin || x.recorded_by !== myId) ? <ActButton label="Confirm" name="distributor_drop_act" p={{ id: x.id, what: 'confirm' }} onDone={reload} /> : null}
            {ops && ['recorded', 'confirmed'].includes(x.status) ? <ActForm title="Void" action="distributor_drop_act" extra={{ id: x.id, what: 'void' }} send="Void the drop" fields={[{ name: 'reason', label: 'Why it is void', required: true, max: 500 }]} onDone={reload} /> : null}
          </View>))}
      </Panel>
      {v.tips?.length ? <Panel title="Tips">{v.tips.map((t, i) => <P key={i}>{`${day(t.on)}: ${dollarsCents(t.amount_cents)}${t.area ? `, run in ${t.area}` : ''}${t.run_date ? ` on ${day(t.run_date)}` : ''}. ${t.status === 'paid' ? 'Paid' : 'To be paid'}.`}</P>)}</Panel> : null}
      <Panel title="Payouts">
        {v.payouts.length === 0 ? <P quiet>No payouts yet.</P> : v.payouts.map((o) => {
          const a = bv?.airwallex[o.id];
          return (
            <View key={o.id} style={{ gap: space.xs }}>
              <Line sub={`${o.drops} ${o.drops === 1 ? 'drop' : 'drops'}, ${o.doors.toLocaleString('en-CA')} doors, ${day(o.first_drop_on)} to ${day(o.last_drop_on)}${o.note ? `. ${o.note}` : ''}${a ? `. ${awxWord(a)}${a.error ? `. ${a.error}` : ''}` : ''}`}>
                {`${when(o.created_at)}: ${dollarsCents(o.amount_cents)}. ${o.status === 'paid' ? `Paid ${day(o.paid_on)} by ${PAYOUT_METHOD[o.method ?? ''] ?? o.method}${o.reference ? `, ${o.reference}` : ''}` : o.status === 'prepared' ? 'Prepared: an Admin sends it' : 'Cancelled'}`}</Line>
              {o.status !== 'prepared' || !money ? null : !tried && !stopped ? <ActButton label="Cancel the payout" name="distributor_payout_cancel" p={{ id: o.id }} confirm="Cancel the prepared payout." onDone={reload} />
                : !admin ? <P quiet>An Admin cancels it after a look in Airwallex.</P> : (
                  <>
                    <Note kind="warn">{`${stopped ? 'Cancel the transfer in Airwallex first.' : 'Look for this payout in Airwallex first.'} If the money goes out after you cancel here, the distributor is paid twice.`}</Note>
                    <ActForm title="Cancel the payout" action="distributor_payout_cancel" extra={{ id: o.id }} onDone={reload}
                      fields={[{ name: 'checked', kind: 'switch', label: stopped ? `Transfer ${awx?.ref} is cancelled in Airwallex` : `No transfer in Airwallex has the request id ${awx?.ref}` }]} />
                  </>)}
            </View>);
        })}
      </Panel>
      {money ? (
        <Panel title="Pay">
          {prepared ? (
            <>
              <P>{`Prepared: send ${dollarsCents(prepared.amount_cents)} by ${PAYOUT_METHOD[d.payout_method] ?? d.payout_method}${d.payout_email ? ` to ${d.payout_email}` : ''}. The Admin To-do stays open until it is recorded.`}</P>
              {admin && bv?.on && bv.bank?.verified && !retry && (tried || ['', 'canceled', 'failed'].includes(awx?.status ?? '')) ? (
                <>
                  <ActButton label="Send it through Airwallex" kind="primary" name="distributor_payout_approve" p={{ id: prepared.id }} confirm={`Pays ${dollarsCents(prepared.amount_cents)} to the verified account ending ${bv.bank.last4}. The site records it as paid when Airwallex confirms.`} onDone={reload} />
                </>) : null}
              {tried || stopped ? <P>{stopped ? AWX_STOPPED : retry ? AWX_RETRY : AWX_TRIED}</P> : admin ? <ActForm title="Record it as sent" action="distributor_payout_paid" extra={{ id: prepared.id }} initial={{ method: d.payout_method }} onDone={reload}
                fields={[{ name: 'method', label: 'How it was sent', kind: 'select', options: opts(PAYOUT_METHOD) }, { name: 'reference', label: 'Reference', max: 120 }, { name: 'paid_on', label: 'Date sent', kind: 'date' }]} /> : <P quiet>An Admin sends the money by hand and records it here.</P>}
            </>
          ) : toPay > 0 ? (
            <>
              <ActButton label={`Prepare a payout of ${dollarsCents(toPay)}`} kind="primary" name="distributor_payout_prepare" p={{ id: d.id }} confirm="An Admin gets a To-do to send it. Nothing is sent by the site." onDone={reload} />
            </>
          ) : <P quiet>No confirmed drop to pay.</P>}
        </Panel>) : null}
      {bv ? (
        <Panel title="Bank account">
          {bv.bank ? (
            <>
              <P>{`${bv.bank.holder}: institution ${bv.bank.institution_no}, transit ${bv.bank.transit_no}, account ending ${bv.bank.last4}`}</P>
              <P quiet>{bv.bank.verified ? 'Verified with the distributor.' : 'Not verified yet. Call the distributor and read back these numbers before you verify.'}</P>
              {admin && !bv.bank.verified ? <ActButton label="Verified with the distributor" name="distributor_bank_verify" p={{ id: bv.bank.id }} confirm="Only verify after you read these numbers back to the distributor." onDone={reload} /> : null}
            </>) : <P quiet>No bank account yet. The distributor adds one on their statement page.</P>}
          <P quiet>{`Airwallex payouts are ${bv.on ? 'on' : 'off'}.${bv.on ? '' : ' Payouts are sent by hand.'}`}</P>
          {admin ? <ActButton label={bv.on ? 'Turn Airwallex payouts off' : 'Turn Airwallex payouts on'} name="payout_switch" p={{ on: bv.on ? 'false' : 'true' }} confirm={bv.on ? 'Payouts go back to being sent by hand.' : 'Approved payouts are sent through Airwallex.'} onDone={reload} /> : null}
        </Panel>) : null}
      {admin && ['active', 'paused'].includes(d.status) ? (
        <Panel title="Statement link">
          <P quiet>The distributor sees every drop, its amount and what was paid on a private page.</P>
          <ActButton label="Email a new private link" name="distributor_link" p={{ id: d.id }} confirm="Email the distributor a new private link." onDone={reload} />
        </Panel>) : null}
      {d.next_rate_on ? (
        <Panel title="New rate">
          <P>{`${dollarsCents(d.next_rate_cents ?? 0)} per 1,000 doors from ${day(d.next_rate_on)}.`}</P>
          {admin ? <ActButton label="Keep the rate of today" name="distributor_rate_keep" p={{ id: d.id }} confirm="The planned rate does not come. The distributor is told by email." onDone={reload} /> : null}
        </Panel>) : null}
      {ops ? (
        <Panel title="Edit">
          <ActForm title="Change the details" send="Save" action="distributor_save" extra={{ id: d.id }} onDone={reload}
            initial={{ name: d.name, email: d.email ?? '', phone: d.phone ?? '', status: d.status, payout_method: d.payout_method, payout_email: d.payout_email ?? '', rate: centsToDollars(d.rate_per_1000_cents), note: d.note ?? '' }}
            fields={[{ name: 'name', label: 'Name', max: 120 }, { name: 'email', label: 'Email', kind: 'email', max: 200 }, { name: 'phone', label: 'Phone', kind: 'phone', max: 40 },
              { name: 'status', label: 'State', kind: 'select', options: [{ value: 'active', label: 'Active' }, { value: 'paused', label: 'Paused' }, { value: 'ended', label: 'Ended' }] },
              ...(admin ? [{ name: 'payout_method', label: 'Paid by', kind: 'select' as const, options: opts(PAYOUT_METHOD) }, { name: 'payout_email', label: 'e-Transfer email', kind: 'email' as const, max: 200 }, { name: 'rate', label: 'Rate per 1,000 doors, dollars', kind: 'money' as const, hint: 'The distributor is told by email. A lower rate needs days of notice.' }, { name: 'rate_from', label: 'The new rate starts on (YYYY-MM-DD, empty: the first day it can)', max: 10 }] : []),
              { name: 'note', label: 'Staff note', kind: 'textarea', max: 2000 }]} />
        </Panel>) : null}
      {!ops && !money ? <Note kind="warn">You can read this page. Ask Operations or an Admin to change it.</Note> : null}
    </Columns>
  );
}
/** Where a new distributor stands: whose turn it is, what is missing, what to say, and the reminder. */
function Started({ t, d, may, reload }: { t: Track; d: Distributor; may: boolean; reload: () => void }) {
  const cur = t.stages.find((s) => s.state === 'current');
  if (!cur) return null;
  return (
    <Panel title="Getting started">
      <P>{`${waitsOn(t.actor, 'staff', 'AdRunners').replace('the owner', 'the distributor')}. ${actionWords(cur, 'staff')}`}</P>
      <Facts rows={[['Progress', progressWords(t)], ['At this step', `${t.days_in_stage} day${t.days_in_stage === 1 ? '' : 's'}`], ['Still missing', cur.blockers.length ? cur.blockers.join(', ') : null]]} />
      {t.actor === 'owner' ? <P quiet>{`When you call: ${fillScript(cur.call_script, { first_name: d.name.split(' ')[0]! })}`}</P> : null}
      {t.actor === 'owner' && may ? <ActButton label="Remind them of this step" name="distributor_step_nudge" p={{ id: d.id }} onDone={reload} /> : null}
    </Panel>
  );
}
