import { go } from '../../../nav';
import type { RouteProps } from '../../registry';
import { StaffGate } from '../StaffGate';
import { StaffList } from '../StaffList';
import { staffApi } from '../session';
import { day, dollars, statusWord, when } from '../words';
import { BOOKING_STATUSES, pathQuery } from './util';

interface Row { is_test?: boolean; money?: string | null; id: string; number: string; status: string; created_at: string; business_name: string | null; contact_name: string | null; area: string | null; run_date: string | null; slot_type: string; quantity: number | null; estimate_cents: number | null; artwork_status: string; industry: string | null }

/** /staff/bookings: slot requests and bookings, newest first, filtered by status (the site's ?status=). */
export function StaffBookings({ path }: RouteProps) {
  const status = pathQuery(path, 'status');
  const want = BOOKING_STATUSES.includes(status) ? status : undefined;
  return (
    <StaffGate path="/staff/bookings">{() => (
      <StaffList<Row> key={want ?? 'all'} title="Slot requests and bookings" sub="Newest first. This list updates on its own." topics={['bookings']}
        load={() => staffApi.read<Row[]>('bookings', want ? { status: want } : {})} rowKey={(r) => r.id}
        row={(r) => ({ title: `${r.number}, ${r.business_name ?? r.contact_name ?? ''}`, detail: `${r.is_test ? 'Test. ' : ''}${r.money ? `${r.money}. ` : ''}${r.area ?? 'To confirm'}, ${r.run_date ? day(r.run_date) : 'No run yet'}. ${r.slot_type}${r.quantity ? `, ${r.quantity.toLocaleString('en-CA')} doors` : ''}${r.industry ? `. ${r.industry}` : ''}. ${r.artwork_status === 'missing' ? statusWord('missing') : `Artwork ${statusWord(r.artwork_status).toLowerCase()}`}`,
          trailing: dollars(r.estimate_cents) || when(r.created_at), status: r.status })}
        filters={BOOKING_STATUSES.map((s) => ({ id: s, label: statusWord(s), test: (r: Row) => r.status === s }))}
        onOpen={(r) => go(`/staff/bookings/${r.id}`)} empty={{ title: 'Nothing here yet', body: 'New slot requests appear at the top.' }} />
    )}</StaffGate>
  );
}
