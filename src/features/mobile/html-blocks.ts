import type { Block } from './blocks.ts';

// REQ-094: an article body (HTML that is already sanitised or rendered from escaped Markdown) as native blocks. Pure code, no
// dependency. Block tags become blocks; inline tags become plain text; the links of a paragraph follow it as a links block, so a
// sentence's link still opens (a site path opens a native screen, an https address opens outside the app).
type Node = { tag: string; attrs: Record<string, string>; kids: Array<Node | string> };
const VOID = new Set(['br', 'hr', 'img', 'input', 'meta', 'link', 'wbr']);
const SKIP = new Set(['script', 'style', 'head', 'title', 'template', 'svg', 'iframe']);
const NAMED: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '-', mdash: ',', hellip: '...', rsquo: "'", lsquo: "'", rdquo: '"', ldquo: '"' };
const decode = (s: string): string => s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
  if (e[0] === '#') { const n = e[1]?.toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10); return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : ''; }
  return NAMED[e.toLowerCase()] ?? m;
});
const TOKEN = /<!--[\s\S]*?-->|<(\/?)([a-zA-Z][a-zA-Z0-9]*)((?:"[^"]*"|'[^']*'|[^'">])*?)(\/?)>|[^<]+|</g;
const ATTR = /([a-zA-Z][a-zA-Z0-9-]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/g;

function parse(html: string): Node {
  const root: Node = { tag: 'root', attrs: {}, kids: [] };
  const stack: Node[] = [root];
  for (const m of html.matchAll(TOKEN)) {
    const [raw, close, name, rawAttrs, selfClose] = m;
    const top = stack[stack.length - 1]!;
    if (!name) { if (!raw!.startsWith('<!--')) top.kids.push(raw!); continue; }
    const tag = name.toLowerCase();
    if (close) { const i = stack.map((n) => n.tag).lastIndexOf(tag); if (i > 0) stack.length = i; continue; }
    const attrs: Record<string, string> = {};
    for (const a of (rawAttrs ?? '').matchAll(ATTR)) attrs[a[1]!.toLowerCase()] ??= decode(a[2] ?? a[3] ?? a[4] ?? '');
    const node: Node = { tag, attrs, kids: [] };
    top.kids.push(node);
    if (!VOID.has(tag) && !selfClose) stack.push(node);
  }
  return root;
}

const squash = (s: string) => decode(s).replace(/\s+/g, ' ').trim();
function textOf(n: Node | string): string {
  if (typeof n === 'string') return n;
  if (SKIP.has(n.tag)) return '';
  if (n.tag === 'br') return '\n';
  return n.kids.map(textOf).join('');
}
const line = (n: Node | string) => squash(textOf(n));
function linksOf(n: Node | string, out: Array<{ label: string; href: string }> = []): Array<{ label: string; href: string }> {
  if (typeof n === 'string' || SKIP.has(n.tag)) return out;
  if (n.tag === 'a') { const label = line(n), href = n.attrs.href ?? ''; if (label && /^(https:\/\/|mailto:|\/(?!\/))/.test(href)) out.push({ label, href }); return out; }
  for (const k of n.kids) linksOf(k, out);
  return out;
}
const BLOCK = new Set(['p', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'ul', 'ol', 'blockquote', 'table', 'img', 'figure', 'pre', 'hr', 'div', 'section', 'article', 'details', 'summary', 'aside', 'header', 'footer', 'main', 'figcaption', 'dl', 'li']);

/** `origin` turns a site path used as an image address ("/img/a.jpg") into a full address. */
export function htmlBlocks(html: string, origin = ''): Block[] {
  const out: Block[] = [];
  const seenLinks = new Set<string>();
  const addLinks = (n: Node | string) => {
    const ls = linksOf(n).filter((l) => { const k = l.href + l.label; if (seenLinks.has(k)) return false; seenLinks.add(k); return true; });
    if (ls.length) out.push({ kind: 'links', items: ls });
  };
  const image = (n: Node) => {
    const src = n.attrs.src ?? '';
    const full = /^https:\/\//.test(src) ? src : /^\/(?!\/)/.test(src) && origin ? `${origin}${src}` : '';
    if (full) out.push({ kind: 'image', src: full, alt: squash(n.attrs.alt ?? '') });
  };
  const run = (kids: Array<Node | string>) => {
    let buf: Array<Node | string> = [];
    const flush = () => { const t = squash(buf.map(textOf).join('')); if (t) { out.push({ kind: 'text', text: t }); addLinks({ tag: 'span', attrs: {}, kids: buf }); } buf = []; };
    for (const k of kids) {
      if (typeof k === 'string' || !BLOCK.has(k.tag)) { buf.push(k); continue; }
      flush(); one(k);
    }
    flush();
  };
  const one = (n: Node): void => {
    if (SKIP.has(n.tag)) return;
    switch (n.tag) {
      case 'h1': case 'h2': { const t = line(n); if (t) out.push({ kind: 'heading', level: 2, text: t }); return; }
      case 'h3': case 'h4': case 'h5': case 'h6': { const t = line(n); if (t) out.push({ kind: 'heading', level: 3, text: t }); return; }
      case 'p': {
        const imgs = n.kids.filter((k): k is Node => typeof k !== 'string' && k.tag === 'img');
        const t = squash(textOf({ ...n, kids: n.kids.filter((k) => typeof k === 'string' || k.tag !== 'img') }));
        if (t) { out.push({ kind: 'text', text: t }); addLinks(n); }
        imgs.forEach(image); return;
      }
      case 'ul': case 'ol': {
        const items = n.kids.filter((k): k is Node => typeof k !== 'string' && k.tag === 'li');
        const texts = items.map(line).filter(Boolean);
        if (texts.length) { out.push({ kind: 'list', style: n.tag === 'ol' ? 'steps' : 'bullets', items: texts }); items.forEach(addLinks); }
        return;
      }
      case 'blockquote': { const t = line(n); if (t) { out.push({ kind: 'text', text: t, quiet: true }); addLinks(n); } return; }
      case 'pre': { const t = decode(textOf(n)).trim(); if (t) out.push({ kind: 'text', text: t, quiet: true }); return; }
      case 'hr': out.push({ kind: 'divider' }); return;
      case 'img': image(n); return;
      case 'table': {
        const rows: string[][] = [];
        const walk = (x: Node | string) => { if (typeof x === 'string') return; if (x.tag === 'tr') rows.push(x.kids.filter((c): c is Node => typeof c !== 'string' && (c.tag === 'td' || c.tag === 'th')).map(line)); else x.kids.forEach(walk); };
        walk(n);
        const wide = Math.max(0, ...rows.map((r) => r.length));
        const fixed = rows.filter((r) => r.length).map((r) => [...r, ...Array(wide - r.length).fill('')]);
        if (fixed.length) out.push({ kind: 'table', head: fixed[0]!, rows: fixed.slice(1) });
        return;
      }
      case 'li': { const t = line(n); if (t) out.push({ kind: 'list', style: 'bullets', items: [t] }); return; }
      default: run(n.kids);
    }
  };
  run(parse(html).kids);
  return out;
}
