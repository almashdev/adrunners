import { useCallback } from 'react';
import { View } from 'react-native';
import { Empty, P } from '../../../ui';
import { space } from '../../../theme';
import type { RouteProps } from '../../registry';
import type { FieldSpec } from '../form';
import { staffApi } from '../session';
import { ActForm, OpsPage, Panel } from './parts';

interface Supplier { id: string; name: string; contact_name: string | null; email: string; phone: string | null; price_notes: string | null; charges_hst: boolean; terms_days: number; status: string; open_orders: number; orders: number; late: number }
const FIELDS: FieldSpec[] = [{ name: 'name', label: 'Shop name', required: true, max: 120 }, { name: 'contact_name', label: 'Contact person', max: 120 }, { name: 'email', label: 'Email for orders', kind: 'email', required: true }, { name: 'phone', label: 'Phone', kind: 'phone', max: 40 },
  { name: 'terms_days', label: 'Days to pay a bill', kind: 'number' }, { name: 'charges_hst', label: 'They charge HST', kind: 'switch' }, { name: 'price_notes', label: 'Price notes (only staff see them)', kind: 'textarea' }];
const STATUS: FieldSpec = { name: 'status', label: 'Status', kind: 'select', options: [{ value: 'active', label: 'We use them' }, { value: 'ended', label: 'We stopped using them' }] };

/** /staff/print/partners: the shops that print the runs. */
export function StaffPrintPartners({ path }: RouteProps) {
  const load = useCallback(() => staffApi.read<Supplier[]>('suppliers'), []);
  return (
    <OpsPage path={path.split('?')[0]!} title="Print partners" sub="The shops that print our runs. Each order goes to them by email with a private link." load={load}>
      {(rows, reload, me) => {
        const canEdit = me.role !== 'finance';
        return (
          <View style={{ gap: space.m }}>
            {rows.length === 0 ? <Empty title="No printer yet" body={canEdit ? 'Add your first one below, then make a print order from a run.' : 'Operations adds the first one.'} /> : rows.map((s) => (
              <Panel key={s.id} title={s.name}>
                {s.status === 'ended' ? <P quiet>Not used any more</P> : null}
                <P quiet>{[s.contact_name, s.email, s.phone].filter(Boolean).join(', ')}</P>
                <P>{`${s.orders} ${s.orders === 1 ? 'order' : 'orders'}, ${s.open_orders} open${s.late ? `, ${s.late} late` : ''}. Paid within ${s.terms_days} days.`}</P>
                {s.price_notes ? <P quiet>{s.price_notes}</P> : null}
                {canEdit ? <ActForm title={`Change ${s.name}`} action="supplier_save" send="Save" extra={{ id: s.id }} fields={[...FIELDS, STATUS]} onDone={reload}
                  initial={{ name: s.name, contact_name: s.contact_name ?? '', email: s.email, phone: s.phone ?? '', terms_days: String(s.terms_days), charges_hst: String(s.charges_hst), price_notes: s.price_notes ?? '', status: s.status }} /> : null}
              </Panel>))}
            {canEdit ? <Panel title="Add a printer"><ActForm title="New printer" action="supplier_save" send="Add the printer" initial={{ terms_days: '30', charges_hst: 'true' }} fields={FIELDS} onDone={reload} /></Panel> : null}
          </View>);
      }}
    </OpsPage>
  );
}
