// The auth service's short-lived key for the new password step. Kept in memory only (never stored), valid for 15 minutes, used once.
let held: { key: string; until: number } | null = null;
export const setReset = (key: string, now = Date.now()) => { held = { key, until: now + 15 * 60_000 }; };
export const takeReset = (now = Date.now()): string | null => { const h = held; held = null; return h && h.until > now ? h.key : null; };
