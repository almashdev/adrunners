// Lighthouse on the production build (speed budgets of CLAUDE.md: LCP under 2.5 s, no layout shift), run in CI after the
// browser tests against the same test stack. Budgets are in .lighthouserc.json.
//   npm run build && PGADMIN=postgres://postgres@127.0.0.1:5432/postgres npm run lighthouse
import { spawn } from 'node:child_process';
import { startStack } from './stack.ts';

const S = await startStack({ port: Number(process.env.LH_PORT ?? 3105), db: 'adrunners_lh' });
const code = await new Promise<number>((resolve) => {
  const p = spawn('npx', ['--yes', '@lhci/cli@0.15', 'autorun', '--config=.lighthouserc.json'], { stdio: 'inherit', env: { ...process.env, LH_BASE: S.BASE } });
  p.on('exit', (c) => resolve(c ?? 1));
});
await S.stop();
process.exit(code);
