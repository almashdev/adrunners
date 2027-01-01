import { useCallback, useEffect, useState } from 'react';
import { Button, Empty, Field, H1, Note, P, Pair, Screen, Skeleton } from '../../../ui';
import { Choice, DateField } from '../../../pick';
import { Table } from '../../../view/Blocks';
import type { RouteProps } from '../../registry';
import { StaffGate } from '../StaffGate';
import { useLive } from '../live';
import { day, when } from '../words';
import { FILES, type Ledger, type LedgerTable } from './api';
import { opsApi } from './native';
import { ActForm, FileButton, Panel } from './parts';
import { pathQuery } from './util';

const LINES = [1, 2, 3, 4];

/** An account's number and its name share a column, so the amounts stay in sight on a phone. */
export const oneName = (t: LedgerTable): LedgerTable => (t.head[0] === 'Account' && t.head[1] === 'Name' ? { ...t, head: ['Account', ...t.head.slice(2)], rows: t.rows.map((r) => [[r[0], r[1]].filter(Boolean).join(' '), ...r.slice(2)]) } : t);
/** One ledger table: columns as wide as their longest figure, scrolled sideways on a phone when they do not fit. */
export function TableView({ t: whole }: { t: LedgerTable }) {
  const t = oneName(whole);
  const nums = t.head.map((_, j) => j).filter((j) => t.rows.some((r) => r[j]) && t.rows.every((r) => !r[j] || /^[-(]?\$?[\d,]+\.\d\d\)?$/.test(r[j]!)));
  return <Panel title={t.title}>{t.rows.length === 0 ? <P quiet>Nothing in this period.</P> : <Table b={{ t: 'table', head: t.head, rows: t.rows, right: nums }} />}</Panel>;
}

/** /staff/accounting: trial balance, profit and loss, balance sheet, general ledger, GST/HST and what is owed (Finance and Admin). */
export function StaffAccounting({ path }: RouteProps) {
  return <StaffGate path="/staff/accounting">{(me) => <Body path={path} admin={me.role === 'admin'} />}</StaffGate>;
}
function Body({ path, admin }: { path: string; admin: boolean }) {
  const [view, setView] = useState(pathQuery(path, 'view') || 'tb');
  const [from, setFrom] = useState(''); const [to, setTo] = useState(''); const [account, setAccount] = useState('');
  const [d, setD] = useState<Ledger | null>(null);
  const [err, setErr] = useState('');
  const [q, setQ] = useState<{ view: string; from?: string; to?: string; account?: string }>({ view });
  const load = useCallback(async () => {
    const r = await opsApi.ledger(q);
    if (r.ok) { setD(r.data); setErr(''); setFrom(r.data.from); setTo(r.data.to); } else setErr(r.error);
  }, [q]);
  useEffect(() => { Promise.resolve().then(load); }, [load]);
  useLive(['settings'], load);
  const asOf = view === 'tb' || view === 'bs';
  const show = (v: string) => { setView(v); setQ({ view: v, from: from || undefined, to: to || undefined, account: account || undefined }); };
  const cur = { view, from: from || undefined, to: to || undefined, account: account || undefined };
  return (
    <Screen onRefresh={load}>
      <H1>Accounting</H1>
      <P quiet>{`AdRunners keeps its own books. Every payment, refund, payout and chargeback is posted as a balanced entry within a minute, once. Amounts are in ${d?.currency ?? 'CAD'}.`}</P>
      <Choice label="Report" value={view} onChange={show} few={1} options={Object.entries(d?.views ?? { tb: 'Trial balance', pl: 'Profit and loss' }).map(([id, label]) => ({ id, label }))} />
      <Pair>
        {asOf ? null : <DateField label="From" value={from} onChange={setFrom} clear={false} />}
        <DateField label={asOf ? 'As of' : 'To'} value={to} onChange={setTo} clear={false} />
      </Pair>
      {view === 'gl' ? <Field label="Account (blank: all)" value={account} onChangeText={setAccount} keyboardType="numeric" maxLength={4} placeholder="4000" /> : null}
      <Button title="Show" onPress={() => setQ(cur)} />
      {d ? <Pair><FileButton label="CSV" path={FILES.ledgerExport(cur, 'csv')} filename={`adrunners-${view}.csv`} /><FileButton label="PDF" path={FILES.ledgerExport(cur, 'pdf')} filename={`adrunners-${view}.pdf`} /></Pair> : null}
      {err ? <Note kind="bad">{err}</Note> : null}
      {d && d.problems > 0 ? <Note kind="warn">{`${d.problems} money events could not be posted. They are on the to do list for Finance.`}</Note> : null}
      {!d && !err ? <Skeleton cards={2} /> : null}
      {d ? d.tables.map((t) => <TableView key={t.title} t={t} />) : null}
      {d && d.tables.length === 0 ? <Empty title="Nothing in this period." /> : null}
      {d && view === 'journal' ? (
        <>
          <Panel title="Write a manual entry">
            <P quiet>For what the platform does not post itself: bank fees, printer bills (5100), distributor pay (5110), HST paid on bills (1300), a remittance to the CRA, an opening balance. Debits must equal credits. Entries are never changed; reverse one instead.</P>
            <ActForm title="Post the entry" action="ledger_entry" onDone={load}
              fields={[{ name: 'posted_on', label: 'Date', kind: 'date' }, { name: 'memo', label: 'What it is for', required: true, max: 300 }, { name: 'ref', label: 'Reference (optional)', max: 80 },
                ...LINES.flatMap((i) => [{ name: `account_${i}`, label: `Account ${i} (4 digits: ${d.accounts.slice(0, 3).map((a) => a.code).join(', ')}...)`, kind: 'number' as const }, { name: `debit_${i}`, label: `Debit ${i}`, kind: 'money' as const }, { name: `credit_${i}`, label: `Credit ${i}`, kind: 'money' as const }])]} />
            {d.accounts.length ? <P quiet>{d.accounts.map((a) => `${a.code} ${a.name}`).join('. ')}</P> : null}
          </Panel>
          <Panel title="Reverse a manual entry">
            <ActForm title="Reverse it" action="ledger_entry" extra={{ action: 'reverse' }} fields={[{ name: 'id', label: 'Entry number', kind: 'number', required: true }]} onDone={load} />
          </Panel>
          <Panel title="Close a month">
            <P quiet>A closed month takes no manual entries; anything the platform posts for it lands on the first open day after. Close a month once the bank and Airwallex statements match.</P>
            <ActForm title="Close the month" action="ledger_period" fields={[{ name: 'month', label: 'Month (any day in it)', kind: 'date', required: true }]} onDone={load} />
            {d.periods.length === 0 ? <P quiet>No month is closed yet.</P> : d.periods.map((p) => <P key={p.month} quiet>{`${String(p.month).slice(0, 7)}: closed ${day(p.closed_at) || when(p.closed_at)}${p.by ? `, by ${p.by}` : ''}`}</P>)}
            {admin && d.periods.length ? <ActForm title="Reopen" action="ledger_period" extra={{ action: 'reopen' }} fields={[{ name: 'month', label: 'Month', kind: 'select', required: true, options: d.periods.map((p) => ({ value: p.month, label: String(p.month).slice(0, 7) })) }]} onDone={load} /> : null}
          </Panel>
        </>) : null}
    </Screen>
  );
}
