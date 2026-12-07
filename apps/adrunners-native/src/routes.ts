import parity from '../parity.json';
import { resolveRoute, type Resolved, type Table } from './routing';

// In-app routes with no website page (the app's own screens), added to the site table.
const EXTRA: Table = { '/account/bookings/[number]': 'Booking', '/investor/in/[token]': 'InvestorLink' };
export const TABLE: Table = { ...(parity as Table), ...EXTRA };
export const resolve = (path: string): Resolved => resolveRoute(path, TABLE);
