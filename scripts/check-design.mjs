// The owner's design rules (docs/almash-port/design-rules-reels.md) as a check. Fails on: 100vh or h-screen, linear easing on
// a UI transition, a solid hex border in a component, an input under 16 px, a hover rule outside (hover: hover), and a
// transition or UI animation over 300 ms. Ambient and brand animations are listed in AMBIENT (they are not UI feedback).
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const AMBIENT = new Set(['marquee', 'skeleton-sweep', 'shimmer', 'hang-on', 'street-drop-a', 'street-walk', 'street-step', 'street-count', 'adg-fan', 'adg-shine', 'adg-fall', 'adg-flip', 'adg-tumble', 'adg-capsule']);
const root = new URL('..', import.meta.url).pathname;
const walk = (d) => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : /\.(tsx|ts|css)$/.test(f) ? [p] : []; });
const bad = [];
const note = (f, i, msg) => bad.push(`${f.replace(root, '')}:${i + 1}: ${msg}`);

for (const f of walk(join(root, 'src'))) {
  const lines = readFileSync(f, 'utf8').split('\n');
  const css = f.endsWith('.css');
  let hoverDepth = 0, depth = 0; const stack = [];
  lines.forEach((line, i) => {
    const code = line.replace(/\/\*.*?\*\//g, '').replace(/\/\/.*$/, (m) => (/https?:/.test(line) ? m : ''));
    // a line that says both is right: 100vh is what a browser without dvh reads (kit 0.65.1)
    if (/\b100vh\b|\bh-screen\b|\bmin-h-screen\b/.test(code) && !/\b100dvh\b/.test(code)) note(f, i, 'use 100dvh (min-h-dvh), not 100vh');
    if (/ease-linear|transition[^;]*\blinear\b/.test(code) && !/progress|spin|scroll-progress/.test(code) && !/0\.05s linear/.test(line)) note(f, i, 'linear easing on a UI transition');
    if (/border(-[a-z]+)?:\s*\d+px solid #[0-9a-fA-F]{3,8}/.test(code) || /border-\[#[0-9a-fA-F]{3,8}\]/.test(code)) note(f, i, 'border uses a solid hex colour: use an alpha colour');
    if (/<(input|select|textarea)\b[^>]*className="[^"]*\btext-(xs|sm)\b/.test(code)) note(f, i, 'input text under 16 px (use text-base)');
    for (const m of code.matchAll(/transition[^;{}]*?(\d*\.?\d+)(ms|s)\b/g)) { const ms = m[2] === 's' ? Number(m[1]) * 1000 : Number(m[1]); if (ms > 300 && !/delay/.test(m[0])) note(f, i, `transition of ${ms} ms (limit 300 ms)`); }
    for (const m of code.matchAll(/animation:\s*([a-z-]+)\s+(\d*\.?\d+)(ms|s)/g)) { const ms = m[3] === 's' ? Number(m[2]) * 1000 : Number(m[2]); if (ms > 300 && !AMBIENT.has(m[1])) note(f, i, `animation ${m[1]} of ${ms} ms (limit 300 ms)`); }
    if (css) {
      // a :hover rule must sit inside @media (hover: hover)
      const open = (code.match(/\{/g) ?? []).length, close = (code.match(/\}/g) ?? []).length;
      if (/@media[^{]*hover:\s*hover/.test(code)) stack.push(depth + open - close);
      if (/:hover/.test(code) && !/\bgroup-hover|hover:/.test(code.replace(/:hover/g, '')) && !stack.length) note(f, i, ':hover outside @media (hover: hover)');
      depth += open - close; while (stack.length && depth < stack[stack.length - 1]) stack.pop();
      void hoverDepth;
    }
  });
}
if (bad.length) { console.error(`${bad.length} design rule problems:\n${bad.join('\n')}`); process.exit(1); }
console.log('design rules: ok');
