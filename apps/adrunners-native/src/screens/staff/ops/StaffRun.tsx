import { useCallback, useState } from 'react';
import { readyState, type ReadyLine } from '@almash/kit/ready/model';
import { View } from 'react-native';
import { go } from '../../../nav';
import { Button, Group, HeadBadges, P, Row } from '../../../ui';
import { space } from '../../../theme';
import type { RouteProps } from '../../registry';
import { staffApi } from '../session';
import { day, statusWord, when } from '../words';
import { ActButton, ActForm, Fill, Line, NextStep, OpsPage, Panel, Pick, StaffBadge } from './parts';
import { Ready } from '../../../ready';
import { RunPhotos, type RunPhotoSet } from './RunPhotos';
import { RunRoutesSlot } from './RunRoutesSlot';
import { pathQuery, PROOF_SHORT } from './util';

interface Run { id: string; area: string; run_date: string; status: string; capacity: number; open_slots: number; notes: string | null; artwork_due: string; unready: string[]; next: string[]; ready: ReadyLine[] | null; photos: RunPhotoSet
  print: { id: string; number: string; status: string; due_on: string; ready_on: string | null; supplier: string; late: boolean } | null
  bookings: Array<{ id: string; number: string; status: string; money?: string | null; business_name: string | null; industry: string | null; quantity: number | null; artwork_status: string; proof_status: string; own_prints: boolean; ready: boolean }>
  open_industries: Array<{ id: string; name: string }>; other_runs: Array<{ id: string; run_date: string; open_slots: number }>; history: Array<{ at: string; from: string | null; to: string; by: string | null }>
  next_step: { title: string; detail: string; label?: string; tab?: string; to?: string; url?: string } }
interface Printer { id: string; name: string; status: string }
const TABS = [['slots', 'Slots'], ['print', 'Print'], ['routes', 'Routes and photos'], ['plan', 'Date and notes'], ['history', 'History']] as const;

/** /staff/runs/[id]: one run with its slots, its print order, its date and its history. */
export function StaffRun({ path, params }: RouteProps) {
  const id = params.id ?? '';
  const load = useCallback(async () => {
    const [r, printers] = await Promise.all([staffApi.read<Run | null>('run', { id }), staffApi.read<Printer[]>('suppliers')]);
    if (!r.ok) return r;
    if (!r.data) return { ok: false as const, code: 'not_found' as const, error: 'That run was not found.' };
    return { ok: true as const, data: { r: r.data, printers: printers.ok ? printers.data.filter((s) => s.status === 'active') : [] } };
  }, [id]);
  return (
    <OpsPage path={path.split('?')[0]!} title="Run" topics={['runs', 'bookings']} load={load}
      head={({ r }) => ({ eyebrow: 'Run', title: `${r.area}, ${day(r.run_date)}`, lead: r.status === 'planned' ? `Artwork by ${day(r.artwork_due)}` : undefined,
        children: <><HeadBadges><StaffBadge status={r.status} /></HeadBadges><Fill onDark booked={r.capacity - r.open_slots} capacity={r.capacity} /></> })}>
      {({ r, printers }, reload, me) => <Body r={r} printers={printers} reload={reload} role={me.role} start={pathQuery(path, 'tab')} />}
    </OpsPage>
  );
}

function Body({ r, printers, reload, role, start }: { r: Run; printers: Printer[]; reload: () => void; role: string; start: string }) {
  const [tab, setTab] = useState<string>(TABS.some(([t]) => t === start) ? start : 'slots');
  const canRun = role === 'admin' || role === 'ops', n = r.next_step, booked = r.capacity - r.open_slots, live = r.bookings.length;
  return (
    <View style={{ gap: space.m }}>
      <NextStep title={n.title} detail={n.detail}>
        {n.to ? (canRun ? <ActButton label={n.label ?? 'Next'} name="run_move" kind="primary" p={{ id: r.id, to: n.to }} confirm={n.detail} onDone={reload} /> : null)
          : n.url ? (role === 'sales' ? null : <Button title={n.label ?? 'Open'} onPress={() => go(n.url!)} />) : n.tab && n.tab !== tab ? <Button title={n.label ?? 'Open'} onPress={() => setTab(n.tab!)} /> : null}
      </NextStep>
      {r.ready && booked > 0 ? <Ready lines={canRun ? r.ready : r.ready.map((l) => (l.key === 'prints' || l.key === 'routes' ? { ...l, who: 'Operations' } : l))} what="this run" open={(href) => (href.startsWith(`/staff/runs/${r.id}?tab=`) ? () => setTab(href.split('tab=')[1]!) : () => go(href))} /> : null}
      {canRun && r.status === 'printing' && r.ready && !readyState(r.ready, 'this run').good ? <ActButton label="Send it out anyway" name="run_move" p={{ id: r.id, to: 'out', anyway: true }} confirm="Only when you know what is missing and the runners leave now. Every advertiser on this run gets an email." onDone={reload} /> : null}
      <Pick label="Parts of this run" on={tab} onPick={setTab} items={TABS.map(([id, label]) => ({ id, label, dot: n.tab === id }))} />
      {tab === 'slots' ? (
        <>
          {live === 0 ? <P quiet>No business is on this run yet. Offer it from a lead or a slot request.</P> : <Group>{r.bookings.map((b, i) => (
            <Row key={b.id} last={i === live - 1} title={[b.number, b.business_name].filter(Boolean).join(', ')} badge={<StaffBadge status={b.status} />} onPress={() => go(`/staff/bookings/${b.id}${b.ready ? '' : '?tab=artwork'}`)}
              detail={`${[b.industry, b.quantity ? `${b.quantity.toLocaleString('en-CA')} doors` : null, b.money].filter(Boolean).join(', ')}\n${b.own_prints ? 'Brings its own prints' : b.ready ? 'Ready to print' : b.artwork_status === 'missing' ? 'Artwork missing' : PROOF_SHORT[b.proof_status] ?? b.proof_status}`} />))}</Group>}
          {r.status === 'planned' && r.open_slots > 0 ? <Panel title="Industries still open"><P quiet>{`${r.open_slots} ${r.open_slots === 1 ? 'slot is' : 'slots are'} open. Each of these can take one.`}</P><P>{r.open_industries.map((i) => i.name).join(', ')}</P></Panel> : null}
        </>) : null}
      {tab === 'print' ? (r.print ? (
        <Panel title={`Print order ${r.print.number}`}>
          <P>{`${r.print.supplier}: ${statusWord(r.print.status)}${r.print.late ? ', late' : ''}. Due ${day(r.print.due_on)}${r.print.ready_on ? `, ready ${day(r.print.ready_on)}` : ''}.`}</P>
          {role === 'sales' ? null : <Button title="Open the order" onPress={() => go(`/staff/print/${r.print!.id}`)} />}
        </Panel>
      ) : !['planned', 'printing'].includes(r.status) ? <P quiet>This run had no print order.</P> : booked === 0 ? <P quiet>Nothing is booked on this run yet, so there is nothing to print.</P> : !canRun ? <P quiet>Operations makes the print order for this run.</P> : (
        <>
          <Panel title="Make a print order">
            {printers.length === 0 ? <><P>Add your printer first.</P><Button title="Print partners" onPress={() => go('/staff/print/partners')} /></> : (
              <ActForm open title="Pick the printer" action="print_order_new" send="Make the order" extra={{ run_id: r.id }} initial={{ supplier_id: printers.length === 1 ? printers[0]!.id : '' }} fields={[{ name: 'supplier_id', label: 'Printer', kind: 'select', required: true, options: printers.map((s) => ({ value: s.id, label: s.name })) }]} onDone={reload} />)}
            <P quiet>The order lists each approved proof with its size and quantity. You check it before it goes to the printer.</P>
            <Button kind="quiet" title="Compare print prices" onPress={() => go('/staff/supplier-prices')} />
          </Panel>
          {r.next.includes('printing') ? (
            <Panel title="Printed without an order">
              {r.unready.length ? <P>{`No approved proof for ${r.unready.join(', ')}.`}</P> : <P quiet>Use this when the prints are arranged another way.</P>}
              <ActButton label={r.unready.length ? 'Send to print without them' : 'Send to print'} name="run_move" p={{ id: r.id, to: 'printing', ...(r.unready.length ? { anyway: true } : {}) }} confirm={r.unready.length ? `These have no approved proof: ${r.unready.join(', ')}. They will not be printed.` : 'The run moves to printing.'} onDone={reload} />
            </Panel>) : null}
        </>)) : null}
      {tab === 'routes' ? <><RunRoutesSlot runId={r.id} role={role} />{canRun && r.photos.open ? <RunPhotos runId={r.id} photos={r.photos} reload={reload} /> : null}</> : null}
      {tab === 'plan' ? (!canRun ? <Panel title="Notes"><P>{r.notes || 'No notes.'}</P></Panel> : (
        <>
          <Panel title="Slots and notes"><ActForm title="Change slots and notes" action="run_set" send="Save" extra={{ id: r.id }} initial={{ capacity: String(r.capacity), notes: r.notes ?? '' }} fields={[{ name: 'capacity', label: 'Slots', kind: 'number', required: true }, { name: 'notes', label: 'Notes', kind: 'textarea', max: 1000 }]} onDone={reload} /></Panel>
          {r.status === 'planned' ? (
            <>
              <Panel title="Move the date">
                <P quiet>{live ? `Each of the ${live === 1 ? 'businesses' : `${live} businesses`} on this run gets an email with the new date.` : 'No business is on this run, so nobody is told.'}</P>
                <ActForm title="Pick a new date" action="run_date_set" send="Move the run" extra={{ id: r.id }} initial={{ run_date: r.run_date }} fields={[{ name: 'run_date', label: 'New date', kind: 'date', required: true }, { name: 'reason', label: 'Why, for the advertisers (optional)', max: 500 }, { name: 'anyway', label: 'Another run in that month is fine', kind: 'switch' }]} onDone={reload} />
              </Panel>
              <Panel title="Skip this run">
                {live && r.other_runs.length === 0 ? <P>Businesses are on this run and the area has no other planned run. Add a run first, then skip this one.</P> : (
                  <>
                    <P quiet>{`${live ? 'All of them move and get an email, or nothing changes. ' : ''}The website stops offering this date.`}</P>
                    <ActForm title="Skip the run" action="run_skip" extra={{ id: r.id }} fields={[...(live ? [{ name: 'to_run', label: 'Move the businesses to', kind: 'select' as const, required: true, options: r.other_runs.map((o) => ({ value: o.id, label: `${day(o.run_date)} (${o.open_slots} open)` })) }] : []), { name: 'reason', label: 'Why (optional)', max: 500 }]} onDone={reload} />
                  </>)}
              </Panel>
            </>) : null}
        </>)) : null}
      {tab === 'history' ? <Panel title="History">{r.history.length === 0 ? <P quiet>No changes yet.</P> : r.history.map((h, i) => <Line key={i} sub={`${when(h.at)}${h.by ? `, by ${h.by}` : ''}`}>{`${statusWord(h.from ?? '')} to ${statusWord(h.to)}`}</Line>)}</Panel> : null}
    </View>
  );
}
