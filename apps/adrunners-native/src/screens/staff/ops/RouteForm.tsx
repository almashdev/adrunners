import { View } from 'react-native';
import { Badge } from '../../../ui';
import { space } from '../../../theme';
import type { FieldSpec } from '../form';
import { ROUTE_WORD, type Person, type StaffRouteRow } from './routes';

/** The fields of a route, in the site's order and words (src/features/routes/Staff.tsx). */
export const ROUTE_FIELDS: FieldSpec[] = [
  { name: 'name', label: 'Route name', required: true, max: 80 },
  { name: 'hood', label: 'Neighbourhood or postal area', kind: 'hood', required: true, max: 80 },
  { name: 'doors_planned', label: 'Doors planned', kind: 'number', required: true },
  { name: 'due_from', label: 'First day', kind: 'date', required: true },
  { name: 'due_to', label: 'Last day', kind: 'date', required: true },
  { name: 'streets', label: 'Streets, one on each line', kind: 'textarea', max: 4000 },
  { name: 'instructions', label: 'Instructions for the distributor', kind: 'textarea', max: 2000, hint: 'The distributor reads this. Leave out who the advertisers are and what they pay.' }
];
/** The people a route can be offered to: the offer goes by email, so one without an address is left out. */
export const personOptions = (list: Person[]) => [{ value: '', label: 'Nobody' }, ...list.filter((d) => d.has_email).map((d) => ({ value: d.id, label: d.name }))];
export const RouteBadges = ({ r }: { r: Pick<StaffRouteRow, 'status' | 'late'> }) => (
  <View style={{ flexDirection: 'row', gap: space.s }}>
    {r.late ? <Badge kind="bad">Late</Badge> : null}
    <Badge kind={r.status === 'approved' ? 'ok' : r.status === 'unassigned' || r.status === 'finished' ? 'warn' : 'accent'}>{ROUTE_WORD[r.status] ?? r.status}</Badge>
  </View>);
