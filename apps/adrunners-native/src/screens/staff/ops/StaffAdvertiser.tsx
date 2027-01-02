import { View } from 'react-native';
import { go } from '../../../nav';
import { Columns, Note, P, Row } from '../../../ui';
import { space } from '../../../theme';
import type { RouteProps } from '../../registry';
import { staffApi } from '../session';
import { PhoneShow } from '../PhoneShow';
import { day, phoneShown, when } from '../words';
import { CallFirst, type CallFirstState } from '../sales/CallFirst';
import { PersonHistory } from '../sales/PersonHistory';
import { FILES } from './api';
import { ActButton, ActForm, EmailForm, Facts, FileButton, Line, OpsPage, Panel, StaffBadge } from './parts';
import { DataCheckCard } from './StaffDataChecks';
import { advertiserName, dollarsCents, NOTICE_TITLE } from './util';

interface Adv { call_first?: CallFirstState | null; id: string; email: string | null; name: string | null; business_name: string | null; phone: string | null; postal_code: string | null; has_account: boolean; blocked: boolean; person_only?: boolean; created_at: string;
  bookings: Array<{ id: string; number: string; status: string; money?: string | null; created_at: string; area: string | null; run_date: string | null; slot_type: string; quantity: number | null; quote_cents: number | null; tax_cents: number | null; paid_cents: number }>;
  notices: Array<{ code: string; at: string; number: string | null }>; documents: Array<{ id: string; kind: string; subject: string; created_at: string }>; promos: Array<{ code: string; label: string }>; rewards: { runs: number; bp: number; next_runs: number | null; next_bp: number | null } | null;
  checks: Array<{ code: string; level: string; title: string }>; data_checks?: unknown; terms: Array<{ version: number; at: string }> }

/** /staff/advertisers/[id]: the account as the advertiser sees it, read only (the read is logged by the database). */
export function StaffAdvertiser({ params }: RouteProps) {
  const id = params.id ?? '';
  return (
    <OpsPage path={`/staff/advertisers/${id}`} title="Advertiser" load={() => staffApi.read<Adv>('advertiser', { id })}
      head={(a) => ({ eyebrow: 'Advertiser', title: advertiserName({ business_name: a.business_name, contact_name: a.name, email: a.email }), lead: a.blocked ? 'Account closed' : a.has_account ? 'Has an account' : 'No account yet' })}>
      {(a, reload, me) => (
        <Columns gap={space.m}>
          <Note kind="warn">You are viewing this account as the advertiser sees it. Their own page cannot be changed from here, and this view is logged.</Note>
          <Panel title="Reach them">
            <Facts rows={[['Name', a.name], ['Email', a.email], ['Phone', phoneShown(a.phone)], ['Postal code', a.postal_code], ['Account', a.blocked ? 'Closed' : a.has_account ? 'Has an account' : 'No account'], ['Since', when(a.created_at)]]} />
            {me.role === 'finance' || !a.email || a.blocked ? null : a.call_first ? <CallFirst s={a.call_first} onDone={reload} /> : <EmailForm to={a.email} id={`inbox:customer:${a.id}`} onDone={reload} />}
            <PhoneShow phone={a.phone} kind="advertiser" id={a.id} />
          </Panel>
          <DataCheckCard issues={a.data_checks} subject="advertiser" id={a.id} canRemind={!!a.email && !a.blocked} reload={reload} />
          {me.role !== 'finance' && !a.blocked ? (
            <Panel title="Who writes to them">
              <P>{a.person_only ? 'Only a person writes to them.' : 'Reminders go out by themselves.'}</P>
              <P quiet>People marked so get no reminder, digest, greeting or automatic text, and no agent writes to them. Sales gets a To do instead. Receipts, quotes, proofs and sign-in links still go.</P>
              <ActButton label={a.person_only ? 'Send reminders again' : 'Only a person writes to them'} name="advertiser_person" p={{ id: a.id, on: a.person_only ? 'false' : 'true' }} onDone={reload} />
            </Panel>) : null}
          <Panel title="Slot requests">
            {a.bookings.length === 0 ? <P quiet>No slot requests.</P> : a.bookings.map((b) => (
              <Row key={b.id} title={[b.number, b.area, b.run_date ? day(b.run_date) : null].filter(Boolean).join(', ')} badge={<StaffBadge status={b.status} />} onPress={() => go(`/staff/bookings/${b.id}`)}
                detail={`${b.slot_type}${b.quantity ? `, ${b.quantity.toLocaleString('en-CA')} doors` : ''}. ${b.quote_cents ? `Price ${dollarsCents(b.quote_cents + (b.tax_cents ?? 0))}. ` : ''}Paid ${dollarsCents(b.paid_cents)}. ${b.money ? `${b.money}. ` : ''}${when(b.created_at)}`} />))}
          </Panel>
          {me.role !== 'finance' || a.bookings.some((b) => b.quote_cents !== null) ? <Panel title="History"><PersonHistory person={`customer:${a.id}`} /></Panel> : null}
          <Panel title="Updates they received">
            {a.notices.length === 0 ? <P quiet>None.</P> : a.notices.map((n, i) => <Line key={i} sub={when(n.at)}>{`${NOTICE_TITLE[n.code] ?? 'Update'}${n.number ? `, ${n.number}` : ''}`}</Line>)}
          </Panel>
          <Panel title="Documents and discounts">
            {a.documents.map((d) => <FileButton key={d.id} label={d.kind.includes('advertising_terms') ? `Signed advertising terms, ${d.subject}` : d.subject} path={FILES.document(d.id)} filename={`${d.subject}.pdf`} />)}
            {a.rewards?.bp ? <Line>{`Repeat advertiser: ${a.rewards.runs} paid slots in 12 months, ${a.rewards.bp / 100} percent off new quotes`}</Line> : null}
            {a.promos.map((p) => <Line key={p.code}>{`${p.code}: ${p.label}`}</Line>)}
            {a.documents.length + a.promos.length === 0 && !a.rewards?.bp ? <P quiet>None.</P> : null}
            <P quiet>{`Terms agreed: ${a.terms.length ? a.terms.map((t) => `version ${t.version}`).join(', ') : 'version 1 (the starting terms)'}`}</P>
          </Panel>
          {me.role === 'admin' && !a.blocked ? (
            <Panel title="Merge a duplicate (Admin)">
              <P quiet>Paste the id of this business's other record. Its slot requests, payments and documents move here, and the other record is closed.</P>
              <ActForm title="Merge it into this one" action="advertiser_merge" extra={{ into: a.id }} fields={[{ name: 'from', label: 'Id of the duplicate', required: true, max: 36 }, { name: 'confirm', label: 'They are the same person', kind: 'switch' }]} onDone={reload} />
            </Panel>) : null}
        </Columns>)}
    </OpsPage>
  );
}
