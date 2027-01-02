import { test, expect } from 'vitest'
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'

test('sql errors in deploy and CI logs: the value part is hidden, the rest is kept (CarmaCars 411ae7e7)', () => {
  const mask = (t: string) => execFileSync('sed', ['-E', '-f', 'scripts/mask-sql-errors.sed'], { input: t, encoding: 'utf8' })
  const a = mask('ERROR:  malformed record literal: "(abc,def@x.ca)"\nDETAIL:  Key (email)=(a@b.ca) already exists.\nDETAIL:  Failing row contains (1, secret).\n')
  expect(a).toContain('malformed record literal: (value hidden')
  expect(a).not.toMatch(/a@b\.ca|secret|abc,def/)
  expect(a).toContain('ERROR:  malformed record')
  const b = mask('psql:db/migrations/0001_platform.sql:9: DETAIL:  Key (id)=(5) already exists.\n')
  expect(b).not.toContain('(5)'); expect(b).toContain('psql:db/migrations/0001_platform.sql:9: DETAIL:')
})
test('the Overview tiles show three a row on a phone (the owner: "you can fit more than 2 buttons side by side")', () => {
  expect(readFileSync('src/app/globals.css', 'utf8')).toMatch(/max-width: 39\.99rem\) \{ \.today-tiles \{ grid-template-columns: repeat\(3,/)
  expect(readFileSync('src/app/staff/page.tsx', 'utf8').match(/className="today-tiles"/g)).toHaveLength(2)
  expect(readFileSync('node_modules/@almash/kit/src/ui/today.css', 'utf8')).toMatch(/\.today-hero__tiles \{ display: grid; grid-template-columns: repeat\(3,/)
})
