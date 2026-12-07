import 'server-only';

/** The staff behind a staff bearer token, or null. Filled in by the staff-core slice (sign-in through the hub, then a token that only this app holds). */
export async function resolveStaffToken(_token: string): Promise<{ id: string; role: string; aal: number } | null> {
  return null;
}
