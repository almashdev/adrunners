// Copies docs/guides/staff.md into src/guides/staff.ts so the portal can render it. --check fails when they differ.
import fs from 'node:fs';
const md = fs.readFileSync('docs/guides/staff.md', 'utf8');
const out = `// Generated from docs/guides/staff.md by scripts/guide.mjs. Edit the Markdown, then run npm run guide.\nexport const STAFF_GUIDE = ${JSON.stringify(md)};\n`;
if (process.argv.includes('--check')) { if (fs.readFileSync('src/guides/staff.ts', 'utf8') !== out) { console.error('src/guides/staff.ts is stale: run npm run guide'); process.exit(1); } }
else fs.writeFileSync('src/guides/staff.ts', out);
