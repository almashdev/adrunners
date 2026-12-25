import { expect, test } from 'vitest'
import brand from '../../apps/adrunners-native/brand.json'
import { APP_EXACT, APP_ID, APP_PREFIXES, appleAssociation, assetLinks } from '@/features/mobile/app-links'

test('the Apple file needs a real ten character Team ID and names the app', () => {
  expect(appleAssociation(undefined)).toBeNull()
  expect(appleAssociation('short')).toBeNull()
  const a = appleAssociation('ABCDE12345') as { applinks: { details: Array<{ appIDs: string[]; components: Array<Record<string, string>> }> } }
  expect(a.applinks.details[0]!.appIDs).toEqual([`ABCDE12345.${APP_ID}`])
  expect(a.applinks.details[0]!.components.map((c) => c['/'])).toContain('/my-request/*')
  expect(a.applinks.details[0]!.components.map((c) => c['/'])).toContain('/app/*')
  expect(a.applinks.details[0]!.components.map((c) => c['/']).some((p) => p?.startsWith('/sso') || p?.startsWith('/api'))).toBe(false)
})
test('the Android file needs well formed SHA-256 fingerprints', () => {
  const fp = Array.from({ length: 32 }, (_, i) => i.toString(16).padStart(2, '0')).join(':').toUpperCase()
  expect(assetLinks(undefined)).toBeNull()
  expect(assetLinks('AA:BB')).toBeNull()
  const l = assetLinks(fp) as Array<{ target: { package_name: string; sha256_cert_fingerprints: string[] } }>
  expect(l[0]!.target.package_name).toBe(APP_ID)
  expect(l[0]!.target.sha256_cert_fingerprints).toEqual([fp])
})

test('the Android prefixes in brand.json are the same list', () => { expect([...APP_PREFIXES]).toEqual(brand.linkPrefixes); expect([...APP_EXACT]).toEqual(brand.linkExact) })
test('the Almash login stays in the browser that began it: the app opens /account, never /account/almash', () => {
  expect(APP_EXACT).toContain('account')
  expect(APP_PREFIXES.some((p) => '/account/almash/callback'.startsWith(`/${p}`))).toBe(false)
})
