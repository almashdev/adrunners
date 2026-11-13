// A strict allow-list HTML sanitiser for article bodies that come from outside this app (the blog feed).
// Nothing runs in the AdRunners origin from that content: unknown tags are dropped (their text is kept), dangerous
// elements are dropped with their content, every attribute is dropped except a short list, and links and images
// may only point at https, mailto or a path on this site. No dependencies.

const ALLOWED = new Set(['p', 'br', 'h2', 'h3', 'h4', 'ul', 'ol', 'li', 'strong', 'b', 'em', 'i', 'u', 's', 'blockquote', 'a', 'img', 'code', 'pre', 'hr',
  'figure', 'figcaption', 'table', 'thead', 'tbody', 'tr', 'th', 'td', 'sup', 'sub']);
const VOID = new Set(['br', 'hr', 'img']);
const RENAME: Record<string, string> = { h1: 'h2', h5: 'h4', h6: 'h4', div: 'p' };
const DROP_WITH_CONTENT = /<(script|style|iframe|object|embed|noscript|template|svg|math|form|textarea|select|button|title|head|frame|frameset|applet|link|meta|base)\b[\s\S]*?(?:<\/\1\s*>|$)/gi;
const NAMED: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", colon: ':', tab: '\t', newline: '\n', nbsp: ' ' };

const decode = (s: string): string => s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);?/gi, (m, e: string) => {
  if (e[0] === '#') { const n = e[1]?.toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10); return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : ''; }
  return NAMED[e.toLowerCase()] ?? m;
});
const escAttr = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
/** Text between tags: stray angle brackets are escaped; an ampersand stays only as part of a plain entity. */
const escText = (s: string): string => s.replace(/&(?!(?:#\d{1,7}|#x[0-9a-f]{1,6}|[a-z]{2,10});)/gi, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** An address a link or an image may use, or null. Decoded first, so an encoded "javascript:" is caught. */
export function safeHref(raw: string, kind: 'link' | 'image'): string | null {
  const v = decode(raw).replace(/[\u0000-\u0020\u007f-\u009f\u200b-\u200f\u2028\u2029\ufeff]/g, '');
  if (/^https:\/\/[a-z0-9.-]+(?::\d+)?(?:[/?#]|$)/i.test(v)) return v;
  if (kind === 'link' && (/^mailto:[^@\s]+@[^@\s]+$/i.test(v) || /^\/(?![/\\])/.test(v) || /^#[\w-]*$/.test(v))) return v;
  return null;
}

const ATTR = /([a-zA-Z][a-zA-Z0-9-]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/g;
function attrs(tag: string, raw: string): string {
  const got: Record<string, string> = {};
  for (const m of raw.matchAll(ATTR)) got[m[1]!.toLowerCase()] ??= m[2] ?? m[3] ?? m[4] ?? '';
  if (tag === 'a') {
    const href = got.href !== undefined ? safeHref(got.href, 'link') : null;
    return href ? ` href="${escAttr(href)}" rel="nofollow noopener noreferrer"` : '';
  }
  if (tag === 'img') {
    const src = got.src !== undefined ? safeHref(got.src, 'image') : null;
    return src ? ` src="${escAttr(src)}" alt="${escAttr(decode(got.alt ?? '').slice(0, 300))}" loading="lazy"` : '';
  }
  return '';
}

export function sanitizeHtml(input: unknown): string {
  if (typeof input !== 'string') return '';
  let s = input.slice(0, 500_000).replace(/\u0000/g, '').replace(/<!--[\s\S]*?(?:-->|$)/g, '').replace(/<!\[CDATA\[[\s\S]*?(?:\]\]>|$)/gi, '').replace(/<[!?][^>]*>?/g, '');
  // twice: removing one dangerous block must not join the halves of another
  for (let i = 0; i < 3; i++) s = s.replace(DROP_WITH_CONTENT, '');
  const TAG = /<(\/?)([a-zA-Z][a-zA-Z0-9]*)((?:[^>"']|"[^"]*"|'[^']*')*)>/g;
  let out = '', last = 0;
  for (const m of s.matchAll(TAG)) {
    out += escText(s.slice(last, m.index));
    last = m.index + m[0].length;
    let name = m[2]!.toLowerCase();
    name = RENAME[name] ?? name;
    if (!ALLOWED.has(name)) continue;
    if (m[1]) { if (!VOID.has(name)) out += `</${name}>`; continue; }
    if (name === 'img') { const a = attrs('img', m[3] ?? ''); if (a) out += `<img${a}>`; continue; }
    out += `<${name}${attrs(name, m[3] ?? '')}>`;
  }
  return out + escText(s.slice(last));
}
