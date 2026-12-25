// Site path -> native screen, from the same table the parity check reads (parity.json: "/route/[param]" -> screen file name).
// Pure code, tested in routing.test.ts. A path that matches nothing, or a page marked "none:", falls back to PageScreen (the kit view screen).
export interface Resolved { screen: string; pattern: string; params: Record<string, string> }
export type Table = Record<string, string>;

const FALLBACK = 'PageScreen';
type Compiled = { pattern: string; screen: string; segs: string[]; rank: number };

const compile = (table: Table): Compiled[] => Object.entries(table).filter(([, v]) => !v.startsWith('none:')).map(([pattern, screen]) => {
  const segs = pattern.split('/').filter(Boolean);
  // static segments first, then one-segment params, then catch-alls
  const rank = segs.reduce((n, s) => n + (s.startsWith('[[...') || s.startsWith('[...') ? 1 : s.startsWith('[') ? 10 : 100), 0) + segs.length;
  return { pattern, screen, segs, rank };
}).sort((a, b) => b.rank - a.rank);

export function resolveRoute(path: string, table: Table): Resolved {
  const clean = (path.split(/[?#]/)[0] ?? '/').replace(/\/+$/, '') || '/';
  const parts = clean.split('/').filter(Boolean).map((p) => { try { return decodeURIComponent(p); } catch { return p; } });
  for (const r of compile(table)) {
    const params: Record<string, string> = {};
    let i = 0, ok = true;
    for (let k = 0; k < r.segs.length && ok; k++) {
      const s = r.segs[k]!;
      const catchAll = /^\[\[?\.\.\.(\w+)\]\]?$/.exec(s);
      const one = /^\[(\w+)\]$/.exec(s);
      if (catchAll) {
        const rest = parts.slice(i);
        if (rest.length === 0 && !s.startsWith('[[')) ok = false; else { params[catchAll[1]!] = rest.join('/'); i = parts.length; }
      } else if (one) { if (i >= parts.length) ok = false; else params[one[1]!] = parts[i++]!; }
      else if (parts[i] === s) i++;
      else ok = false;
    }
    if (ok && i === parts.length) return { screen: r.screen, pattern: r.pattern, params };
  }
  return { screen: FALLBACK, pattern: '', params: {} };
}

/** The staff lists and the advertiser's slots whose records may open beside them: "/staff/bookings" and "/staff/bookings/<id>", or "/staff/leads" and "?id=". */
const byQuery = (href: string) => /[?&](id|thread)=[^&]/.test(href);
export function recordOf(list: string, href: string, table: Table): boolean {
  const { pattern } = resolveRoute(href, table);
  return pattern.startsWith(`${list}/[`) || (pattern === list && byQuery(href));
}
export const isList = (path: string, table: Table): boolean => {
  const { pattern } = resolveRoute(path, table);
  return pattern.startsWith('/staff/') && !byQuery(path) && !pattern.includes('[') && (['/staff/leads', '/staff/phone', '/staff/bug-reports'].includes(pattern) || Object.keys(table).some((p) => p.startsWith(`${pattern}/[`)));
};

/** An address that leaves the app (another site, a phone number, a mail address), or null for a site path. */
export const outside = (href: string): string | null => (/^(https?:|tel:|mailto:|sms:)/.test(href) ? href : null);

/** Pages a person only passes through: once they lead on, Back must not return to them. */
const PASSING = ['/auth/confirm', '/investor/sign-in', '/investor/in', '/pay'];
/** How a path opens over the pages that are open now, oldest first (null: a portal): on top, in place of the page in front, back to the one
 *  just under it ("Back to runs" in a run), or as the same page with other settings ("/staff/bookings?status=booked"). */
export function nextMove(open: Array<string | null>, href: string): 'push' | 'replace' | 'back' | 'same' {
  const bare = (p: string) => p.split(/[?#]/)[0]!.replace(/(.)\/$/, '$1');
  const front = open.at(-1), under = open.at(-2);
  if (!front) return 'push';
  // the page under it may have been opened with settings of its own ("?status=booked", "?sent=1")
  const back = !!under && (under === href || (bare(under) === href && !byQuery(under)));
  if (bare(front) === bare(href)) return byQuery(front) === byQuery(href) || front === href ? 'same' : back ? 'back' : 'push';
  if (back) return 'back';
  const at = bare(front);
  if (PASSING.some((p) => at === p || at.startsWith(`${p}/`)) || (at === '/request' && href.startsWith('/my-request/'))) return 'replace';
  return 'push';
}

/** The screen path of a link that opened the app, "/" for the app's start, or null for the return of a browser sign-in (src/browser-signin.ts reads those itself). */
export function statePath(p: string): string | null {
  const path = (p.split('#')[0] || '/').replace(/^(?!\/)/, '/');
  const bare = path.split('?')[0]!;
  if (bare === '/app/staff-callback' || bare === '/app/account-callback') return null;
  if (bare === '/' || bare === '') return p.includes('#') ? `/#${p.split('#')[1]}` : '/';
  return p.includes('#') ? `${path}#${p.split('#')[1]}` : path;
}
