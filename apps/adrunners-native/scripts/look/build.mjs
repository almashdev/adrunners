// The app in a browser, for looking at layouts without a Mac: node scripts/look/build.mjs [out]. Native modules are stand-ins (stubs.mjs).
import esbuild from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { STUBS } from './stubs.mjs';

const HERE = import.meta.dirname, APP = path.resolve(HERE, '../..'), OUT = path.resolve(process.argv[2] ?? '/tmp/adrunners-look');
const find = (p) => createRequire(`${APP}/package.json`).resolve(p);
await esbuild.build({
  entryPoints: [`${HERE}/entry.jsx`], bundle: true, outfile: `${OUT}/app.js`, format: 'iife', jsx: 'automatic', platform: 'browser', logLevel: 'error', target: 'chrome120',
  define: { 'process.env.NODE_ENV': '"production"', __DEV__: 'false', 'process.env.EXPO_OS': '"web"', global: 'globalThis' },
  resolveExtensions: ['.web.tsx', '.web.ts', '.web.js', '.tsx', '.ts', '.jsx', '.js', '.mjs', '.json'], mainFields: ['browser', 'module', 'main'], loader: { '.js': 'jsx', '.png': 'dataurl', '.ttf': 'dataurl' },
  plugins: [{ name: 'phone', setup(b) {
    b.onResolve({ filter: /^react-native$/ }, () => ({ path: `${HERE}/rn.js` }));
    b.onResolve({ filter: /^rnw$/ }, () => ({ path: find('react-native-web').replace('/dist/cjs/', '/dist/') }));
    b.onResolve({ filter: /^react-native\/(.*)$/ }, () => ({ path: 'empty', namespace: 'stub' }));
    b.onResolve({ filter: /^(react|react-dom)(\/.*)?$/ }, (a) => ({ path: find(a.path) }));
    b.onResolve({ filter: /.*/ }, (a) => (a.path in STUBS ? { path: a.path, namespace: 'stub' } : null));
    b.onLoad({ filter: /.*/, namespace: 'stub' }, (a) => ({ contents: STUBS[a.path] ?? 'export default {};', loader: 'jsx', resolveDir: APP }));
  } }]
});
fs.writeFileSync(`${OUT}/index.html`, '<!doctype html><html><head><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1,viewport-fit=cover"><style>@font-face{font-family:"PlusJakartaSans-Bold";src:url(/b.ttf)}@font-face{font-family:"PlusJakartaSans-ExtraBold";src:url(/x.ttf)}html,body,#root{height:100%;margin:0}#root{display:flex}body{font-family:-apple-system,Inter,"Helvetica Neue",Arial,sans-serif;overflow:hidden}*{overflow-anchor:none}</style></head><body><div id=root></div><script src=/app.js></script></body></html>');
for (const [a, f] of [['b', 'Bold'], ['x', 'ExtraBold']]) fs.copyFileSync(`${APP}/assets/fonts/PlusJakartaSans-${f}.ttf`, `${OUT}/${a}.ttf`);
console.log(OUT, `${(fs.statSync(`${OUT}/app.js`).size / 1e6).toFixed(2)} MB`);
