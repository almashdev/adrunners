import next from 'eslint-config-next';

const config = [
  { ignores: ['public/live-map/**', 'public/vendor/**', '.next/**', 'node_modules/**', 'packages/**', 'next-env.d.ts'] },
  ...next,
  {
    rules: {
      // the database driver is imported in one module only
      'no-restricted-imports': ['error', { paths: [{ name: 'postgres', message: 'Use src/server/db.ts (rpc).' }] }],
      'react/no-unescaped-entities': 'off'
    }
  },
  { files: ['src/server/db.ts', 'scripts/**', 'tests/**'], rules: { 'no-restricted-imports': 'off' } }
];
export default config;
