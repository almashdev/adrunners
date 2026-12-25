import { go } from '../../../nav';
import type { RouteProps } from '../../registry';
import { StaffGate } from '../StaffGate';
import { StaffList } from '../StaffList';
import { staffApi } from '../session';
import { when } from '../words';
import { advertiserName } from './util';

interface Row { id: string; business_name: string | null; contact_name: string | null; email: string | null; phone: string | null; created_at: string; has_account: boolean; blocked: boolean; bookings: number }

/** /staff/advertisers: search by business, name or email (the pull-down Search). */
export function StaffAdvertisers({ path }: RouteProps) {
  void path;
  return (
    <StaffGate path="/staff/advertisers">{() => (
      <StaffList<Row> title="Advertisers" sub="Open an advertiser to see their account the way they see it (read only), or merge a duplicate (Admin)." load={() => staffApi.read<Row[]>('advertisers', { q: '' })} rowKey={(r) => r.id}
        row={(a) => ({ title: advertiserName(a), detail: `${a.contact_name ?? ''}${a.email ? `, ${a.email}` : ''}. ${a.bookings} slot request${a.bookings === 1 ? '' : 's'}. ${a.blocked ? 'Closed' : a.has_account ? 'Has an account' : 'No account'}`, trailing: when(a.created_at) })}
        filters={[{ id: 'acct', label: 'Has an account', test: (a) => a.has_account && !a.blocked }, { id: 'none', label: 'No account', test: (a) => !a.has_account }, { id: 'closed', label: 'Closed', test: (a) => a.blocked }]}
        onOpen={(a) => go(`/staff/advertisers/${a.id}`)} empty={{ title: 'No advertisers match.' }} />
    )}</StaffGate>
  );
}
