import { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';
import { go } from '../../../nav';
import { Button, P, useTheme } from '../../../ui';
import { radius, space } from '../../../theme';
import type { RouteProps } from '../../registry';
import type { Results } from '../../results/model';
import { PAGE_STATE } from '../../results/model';
import { AddressForm, Tally } from '../../results/ResultsSection';
import { PageForm } from '../../results/PageForm';
import { staffApi } from '../session';
import { day, when } from '../words';
import { opsApi, uploadFile } from './native';
import { pickPicture } from '../../results/native';
import { ActButton, Disclose, Facts, FileButton, Line, OpsPage, Panel, Rows, StaffBadge } from './parts';

interface Best { name: string; slots: number; scans: number; enquiries: number; per_1000: number }
interface Row { id: string; number: string; status: string; business_name: string | null; area: string | null; industry: string | null; run_date: string | null; linked: boolean; page: string | null; scans: number; visitors: number; enquiries: number; calls: number }
interface Overview { min: number; rows: Row[]; checks: Array<{ id: string; number: string; business: string }>; areas: Best[]; industries: Best[] }

function BestList({ rows, min }: { rows: Best[]; min: number }) {
  const { c } = useTheme();
  if (!rows.length) return <P quiet>{`Shows once ${min} delivered ${min === 1 ? 'slot has' : 'slots have'} scans to compare.`}</P>;
  const top = Math.max(...rows.map((r) => Number(r.per_1000)), 0.1);
  return <>{rows.slice(0, 8).map((r) => (
    <View key={r.name} style={{ gap: space.xs }}><Line sub={`${r.slots} ${r.slots === 1 ? 'slot' : 'slots'}, ${r.scans} ${r.scans === 1 ? 'scan' : 'scans'}, ${r.enquiries} ${r.enquiries === 1 ? 'enquiry' : 'enquiries'}`}>{`${r.name}: ${Number(r.per_1000).toLocaleString('en-CA')}`}</Line>
      <View style={{ height: 8, width: `${Math.max(1, (Number(r.per_1000) / top) * 100)}%`, backgroundColor: c.ink, borderTopRightRadius: 4, borderBottomRightRadius: 4 }} /></View>))}</>;
}

/** /staff/results: what each door hanger did over 12 months, the best areas and industries, and the pages to check. */
export function StaffResults({ path }: RouteProps) {
  const load = useCallback(() => staffApi.read<Overview>('results'), []);
  return (
    <OpsPage path={path.split('?')[0]!} title="Results" sub="What each door hanger did, over the last 12 months." topics={['bookings']} load={load}>
      {(r) => (<>
        {r.checks.length ? <Panel title="Campaign pages to check">{r.checks.map((x) => <Button key={x.id} kind="quiet" title={`${x.business}, ${x.number}`} onPress={() => go(`/staff/bookings/${x.id}`)} />)}</Panel> : null}
        <Panel title="Best areas, scans per 1,000 doors"><BestList rows={r.areas} min={r.min} /></Panel>
        <Panel title="Best industries, scans per 1,000 doors"><BestList rows={r.industries} min={r.min} /></Panel>
        <Rows rows={r.rows} empty="No paid slots yet." render={(x) => (
          <Panel title={x.business_name ?? x.number}><StaffBadge status={x.status} />
            <Facts rows={[['Area', x.area], ['Run', x.run_date ? day(x.run_date) : null], ['Industry', x.industry], ['Scans', x.scans], ['Visitors', x.visitors], ['Enquiries', x.enquiries], ['Calls', x.calls], ['QR leads to', x.page === 'live' ? 'Campaign page' : x.linked ? 'Their website' : 'Nowhere yet']]} />
            <Button kind="quiet" title={`Open ${x.number}`} onPress={() => go(`/staff/bookings/${x.id}`)} /></Panel>)} />
      </>)}
    </OpsPage>
  );
}

type StaffBookingResults = Results & { log?: Array<{ at: string; from: string | null; to: string | null; by: string }> };
/** The QR code, the campaign page and the results of one slot booking, on its staff screen. */
export function BookingResults({ id, role }: { id: string; role: string }) {
  const [r, setR] = useState<StaffBookingResults | null>(null);
  const load = useCallback(async () => { const a = await staffApi.read<StaffBookingResults | null>('booking_results', { id }); if (a.ok) setR(a.data); }, [id]);
  useEffect(() => { Promise.resolve().then(load); }, [load]);
  if (!r || r.status === 'cancelled') return null;
  const change = async (act: string, p: Record<string, unknown>) => { const a = await opsApi.bookingResults(id, act, p); if (!a.ok) return { ok: false as const, message: a.error }; await load(); return { ok: true as const, message: a.data.message }; };
  async function picture(which: 'logo' | 'photo', remove: boolean): Promise<string | null> {
    try {
      const file = remove ? null : await pickPicture();
      if (!remove && !file) return null;
      const a = await uploadFile(`/staff/results/${id}/picture`, { which }, file, 'Picture added.');
      if (!a.ok) return a.message;
      await load();
      return null;
    } catch (e) { return e instanceof Error ? e.message : 'The picture did not go through. Try again.'; }
  }
  const edit = role !== 'finance', today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Toronto', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  return (
    <Panel title="QR code, campaign page and results">
      <Tally r={r} today={today} />
      <FileButton label="QR code for print (PDF)" path={`/qr/${r.code}/pdf`} filename={`adrunners-qr-${r.code}.pdf`} />
      {edit ? <AddressForm key={`${r.url}${r.target}`} r={r} change={change} /> : <P quiet>{`The QR code leads to ${r.target === 'page' ? 'their campaign page' : r.url ?? 'nowhere yet'}.`}</P>}
      {r.landing_on ? <P>{`Campaign page: ${r.page ? (r.page.waiting ? 'live, with changes to check' : PAGE_STATE[r.page.status]) : r.landing_asked ? 'asked for, not written yet' : 'none'}`}</P> : null}
      {r.landing_on && edit ? <Disclose title={r.page?.status === 'review' || r.page?.waiting ? 'Check the page' : r.page ? 'Edit the page' : 'Write it for them'} open={r.page?.status === 'review' || !!r.page?.waiting}><PageForm key={r.page?.status ?? 'new'} staff r={r} send={change} picture={picture} /></Disclose> : null}
      {(r.log ?? []).map((l, i) => <P key={i} quiet>{`${when(l.at)}, ${l.by}: ${l.from ?? 'no address'} to ${l.to ?? 'no address'}`}</P>)}
    </Panel>
  );
}

interface Wait { id: string; run_id: string; run_date: string; area: string; industry: string; business_name: string | null; name: string; email: string; phone: string | null; status: string; hold_until: string | null; booking_id: string | null; number: string | null }
/** Who waits for a place, by run, first in line on top. Nothing shows when nobody waits. */
export function RunWaitlist({ role }: { role: string }) {
  const [rows, setRows] = useState<Wait[]>([]);
  const load = useCallback(async () => { const a = await staffApi.read<Wait[]>('waitlist'); if (a.ok) setRows(a.data); }, []);
  useEffect(() => { Promise.resolve().then(load); }, [load]);
  const { c } = useTheme();
  if (!rows.length) return null;
  return (
    <Panel title={`Waitlist (${rows.filter((w) => w.status === 'waiting' || w.status === 'offered').length})`}>
      {rows.map((w) => (
        <View key={w.id} style={{ gap: space.xs, borderWidth: 1, borderColor: c.line, borderRadius: radius.inner, padding: space.m }}>
          <Line sub={`${w.area}, ${day(w.run_date)}, ${w.industry}`}>{w.business_name ?? w.name}</Line>
          <P quiet>{`${w.name}, ${w.email}${w.phone ? `, ${w.phone}` : ''}`}</P>
          {w.booking_id ? <Button kind="quiet" title={`Open ${w.number}`} onPress={() => go(`/staff/bookings/${w.booking_id}`)} /> : <P>{w.status === 'waiting' ? 'Waiting' : w.status === 'offered' ? `Held until ${when(w.hold_until)}` : w.status === 'missed' ? 'Did not answer in time' : 'Took the place'}</P>}
          {role !== 'finance' && (w.status === 'waiting' || w.status === 'offered') ? <ActButton label="Remove" name="waitlist_remove" p={{ id: w.id }} confirm="They lose their place in line." onDone={load} /> : null}
        </View>))}
    </Panel>
  );
}
