// Moves the whole repository to a new web domain in one run (docs/hosting/domain-switch.md).
//   node scripts/set-domain.mjs example.ca            change every file that names the domain, then check
//   node scripts/set-domain.mjs example.ca --dry      only list what would change
//   node scripts/set-domain.mjs --check adrunners.ca  fail when a file in scope still names that domain
// The domain itself lives in src/lib/domain.ts (DEFAULT_DOMAIN) and apps/adrunners-native/brand.json. Everything else in
// scope is text that cannot read those: store listings, email samples, tests, guides.
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

export const DOMAIN = /^(?=.{4,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}$/;
// Never touched: migrations and their tests (history that has run), the lock file, and the records of what was decided and when.
const OUT = [/^db\//, /^package-lock\.json$/, /^docs\/(owner|releases|changes|almash-port)\//, /^docs\/handoff\/(EXISTING|BUILD_PLAN|OPEN_QUESTIONS)\.md$/, /^docs\/hosting\/domain-switch\.md$/, /^scripts\/set-domain\.mjs$/, /^tests\/unit\/set-domain\.test\.ts$/, /^src\/lib\/database\.types\.ts$/];
const TEXT = /\.(tsx?|jsx?|mjs|cjs|json|md|txt|css|html|ya?ml|sh|conf|service|example|xml|sql)$|(^|\/)(Dockerfile|\.env\.example)$/;
export const inScope = (path) => TEXT.test(path) && !OUT.some((r) => r.test(path));
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** The domain as a whole name: also as the end of a subdomain or an email address, never inside a longer word (ca.adrunners.app stays).
 *  A name inside a regular expression has its dots escaped: found too, and written back escaped;
 *  so is a name after an encoded slash or at sign in an address. */
export const finder = (domain) => new RegExp(`(?:(?<=%2F|%40)|(?<![a-z0-9-]))${esc(domain).replaceAll('\\.', '\\\\?\\.')}(?![a-z0-9-]|\\.[a-z0-9])`, 'gi');
export const swap = (text, from, to) => text.replace(finder(from), (m) => (m.includes('\\') ? to.replaceAll('.', '\\.') : to));

function main(args) {
  const root = new URL('..', import.meta.url).pathname;
  const files = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard'], { cwd: root, encoding: 'utf8' }).split('\n').filter((f) => f && inScope(f));
  const read = (f) => { try { return readFileSync(join(root, f), 'utf8'); } catch { return ''; } };
  const left = (domain) => files.filter((f) => finder(domain).test(read(f)));
  const at = args.indexOf('--check');
  if (at >= 0) {
    const d = (args[at + 1] ?? '').toLowerCase();
    if (!DOMAIN.test(d)) { console.error('Name the domain to look for: --check old-domain.ca'); return 2; }
    const l = left(d); console.log(l.length ? `${l.length} files still name ${d}:\n${l.join('\n')}` : `No file in scope names ${d}.`); return l.length ? 1 : 0;
  }
  const to = (args.find((a) => !a.startsWith('--')) ?? '').toLowerCase();
  if (!DOMAIN.test(to) || to.startsWith('www.')) { console.error('Give the new domain without https:// or www, for example: node scripts/set-domain.mjs example.ca'); return 2; }
  const from = /DEFAULT_DOMAIN = '([^']+)'/.exec(read('src/lib/domain.ts'))?.[1];
  if (!from) { console.error('src/lib/domain.ts has no DEFAULT_DOMAIN.'); return 2; }
  if (from === to) { console.log(`The domain is already ${to}.`); return 0; }
  const list = left(from);
  if (args.includes('--dry')) { console.log(`${list.length} files would change from ${from} to ${to}:\n${list.join('\n')}`); return 0; }
  for (const f of list) writeFileSync(join(root, f), swap(read(f), from, to));
  const l = left(from);
  if (l.length) { console.error(`Still naming ${from}:\n${l.join('\n')}`); return 1; }
  console.log(`${list.length} files changed from ${from} to ${to}. No file in scope names ${from}.\nLeft on purpose: db/ (migrations are history; the saved settings change in Admin, Settings) and the records under docs/owner, docs/releases and docs/handoff.\nThe website address in the database still is the old one: links, QR codes and the content calendar come back when an Admin saves the new one there (step 8).\nNext: docs/hosting/domain-switch.md.`);
  return 0;
}
if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) process.exit(main(process.argv.slice(2)));
