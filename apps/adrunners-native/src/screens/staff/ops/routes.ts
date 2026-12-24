// Words and rules of the route screens, copied from the site (src/features/routes/model.ts and scatter.ts). Pure code;
// routes.test.ts fails when a copy drifts.
import { day } from '../words.ts';

export interface StaffRouteRow { id: string; run_id: string; run_date: string; area: string; name: string; hood: string; doors_planned: number; doors_done: number | null; due_from: string; due_to: string; status: string;
  distributor_id: string | null; distributor: string | null; late: boolean; started_at: string | null; finished_at: string | null; photos: number; problems: number }
export interface Person { id: string; name: string; has_email: boolean }

export const ROUTE_WORD: Record<string, string> = { unassigned: 'Unassigned', offered: 'Offered', accepted: 'Accepted', started: 'Under way', finished: 'Waiting for review', sent_back: 'Sent back', approved: 'Confirmed', cancelled: 'Cancelled' };
export const PROBLEM: Record<string, string> = { no_flyers: 'No flyers or no junk mail sign', dog: 'Dog', building_closed: 'Building closed', unsafe: 'Not safe', other: 'Something else' };
export const EVENT: Record<string, string> = { offered: 'Offered', removed: 'Taken off', changed: 'Changed', accepted: 'Accepted', declined: 'Declined', started: 'Started', finished: 'Finished', sent_back: 'Sent back', approved: 'Confirmed', cancelled: 'Cancelled' };
export const SHOW = { open: 'All open', unassigned: 'Unassigned', today: 'Today', late: 'Late', review: 'Waiting for review', done: 'Confirmed' } as const;
export type Show = keyof typeof SHOW;
export function shown(r: Pick<StaffRouteRow, 'status' | 'late' | 'due_from' | 'due_to'>, show: Show, today: string): boolean {
  switch (show) {
    case 'unassigned': return r.status === 'unassigned';
    case 'today': return !['approved', 'finished'].includes(r.status) && r.due_from <= today && r.due_to >= today;
    case 'late': return r.late;
    case 'review': return r.status === 'finished';
    case 'done': return r.status === 'approved';
    default: return r.status !== 'approved';
  }
}
export const dueLine = (r: Pick<StaffRouteRow, 'due_from' | 'due_to'>): string => (r.due_from === r.due_to ? day(r.due_from) : `${day(r.due_from)} to ${day(r.due_to)}`);
/** Places as dots in a 0 to 100 square with the true shape kept (north up). Staff screens only. */
export function scatter(p: Array<[number, number]>): Array<[number, number]> {
  if (!p.length) return [];
  const lat = p.map((x) => x[0]), lng = p.map((x) => x[1]), y0 = Math.min(...lat), y1 = Math.max(...lat), x0 = Math.min(...lng), x1 = Math.max(...lng);
  const k = Math.cos((((y0 + y1) / 2) * Math.PI) / 180), w = Math.max((x1 - x0) * k, y1 - y0, 0.0005);
  return p.map(([a, b]) => [Math.round((50 + (((b - (x0 + x1) / 2) * k) / w) * 90) * 10) / 10, Math.round((50 - ((a - (y0 + y1) / 2) / w) * 90) * 10) / 10]);
}
export const spot = (lat: number, lng: number): string => `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}#map=18/${lat}/${lng}`;
