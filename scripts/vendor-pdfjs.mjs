// Copies pdf.js and its worker into public/vendor/pdfjs before each build. The pages that show a PDF load them from there, so
// neither the public bundle nor the server carries them (src/features/documents/pdf-view.ts).
import { copyFileSync, mkdirSync } from 'node:fs';
const from = new URL('../node_modules/pdfjs-dist/', import.meta.url), to = new URL('../public/vendor/pdfjs/', import.meta.url);
mkdirSync(to, { recursive: true });
for (const f of ['legacy/build/pdf.min.mjs', 'legacy/build/pdf.worker.min.mjs', 'LICENSE']) copyFileSync(new URL(f, from), new URL(f.split('/').pop(), to));
