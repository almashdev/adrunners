import 'server-only';
import { rpc } from './db';

// An advertiser finds their own requests, invoices, proofs and runs (0216). The account is always the one of the sign-in.
export interface Found { kind: 'requests' | 'invoices' | 'proofs' | 'runs'; title: string; sub: string; href: string }
const LABEL: Record<Found['kind'], string> = { requests: 'Your requests', invoices: 'Your invoices', proofs: 'Your proofs and artwork', runs: 'Your runs' };
export interface FoundGroup { key: string; label: string; rows: Array<{ title: string; sub: string; href: string }> }
export async function searchAccount(authId: string, q: string): Promise<FoundGroup[]> {
  const rows = await rpc<Found[]>('account_search', { p_auth: authId, p_q: q.slice(0, 60) });
  return (Object.keys(LABEL) as Found['kind'][]).map((key) => ({ key, label: LABEL[key], rows: rows.filter((r) => r.kind === key).map(({ title, sub, href }) => ({ title, sub, href })) })).filter((g) => g.rows.length);
}
