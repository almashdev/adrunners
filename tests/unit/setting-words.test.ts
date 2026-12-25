import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { auditWords, readWords, settingLabel, settingWords } from '@/features/staff/setting-words'

const VALUES: Array<[string, unknown, string]> = [
  ['tax_rate_bp', 1300, '13%'], ['ledger_card_fee_bps', 290, '2.9%'], ['tip_max_cents', 100000, '$1000'], ['ledger_card_fee_cents', 30, '$0.30'],
  ['tip_percents_bp', [1000, 1500, 2000], '10%, 15%, 20%'], ['bundle_tiers', [[2, 500], [3, 1000]], '2 = 5%\n3 = 10%'],
  ['game_prizes', [{ label: '5% off your first run', weight: 50, percent_bp: 500 }, { label: '$100 off', weight: 3, amount_cents: 10000 }], '5% off your first run = 5%, 50\n$100 off = $100, 3'],
  ['social', { enabled: true, per_week: { tiktok: 2, instagram: 3 }, plan_day: 20 }, 'on = yes\ntiktok = 2\ninstagram = 3\nplan day = 20'],
  ['scan_blocked_hosts', ['bit.ly', 't.co'], 'bit.ly\nt.co'],
]
describe('settings in plain words', () => {
  it('shows each value in words and reads the words back to the same value', () => {
    for (const [k, v, words] of VALUES) { expect(settingWords(k, v), k).toBe(words); expect(readWords(k, words), k).toEqual({ value: v }) }
  })
  it('reads what a person types, with a phone or a browser line ending', () => {
    expect(readWords('tip_max_cents', ' 1,000.50 ')).toEqual({ value: 100050 })
    expect(readWords('tax_rate_bp', '13')).toEqual({ value: 1300 })
    expect(readWords('bundle_tiers', '2 = 5%\r\n\r\n6=15\r\n')).toEqual({ value: [[2, 500], [6, 1500]] })
  })
  it('says what is wrong and changes nothing', () => {
    for (const [k, t] of [['tax_rate_bp', '13 percent'], ['tip_max_cents', '-5'], ['tip_max_cents', ''], ['bundle_tiers', '2 = 5%\n3'], ['bundle_tiers', ''], ['tip_percents_bp', '10%, x'], ['game_prizes', 'Free = 0%, 5'], ['game_prizes', 'x = 5%'], ['social', 'tiktok = 2'], ['social', 'on = yes\nplan day = 31'], ['scan_blocked_hosts', 'not a site'], ['brand_name', 'x']] as const)
      expect(readWords(k, t), `${k}: ${t}`).toHaveProperty('error')
  })
  it('no label an Admin reads names cents, basis points or brackets', () => {
    for (const [k] of VALUES) expect(settingLabel(k, 'in cents')).not.toMatch(/in cents|hundredths|\[/)
    expect(settingLabel('brand_name', 'Business name')).toBe('Business name')
  })
  it('an audit line says what was done, without ids', () => {
    expect(auditWords('staff_do', 'booking_quote')).toBe('Booking quote')
    expect(auditWords('payment.manual', 'f67a6a1e-6551-40f4-9af2-942632080039')).toBe('Payment manual')
    expect(auditWords('sign_in', 'sso')).toBe('Sign in, sso')
  })
  it('the app holds the same file', () => {
    expect(readFileSync('apps/adrunners-native/src/screens/staff/ops/setting-words.ts', 'utf8')).toBe(readFileSync('src/features/staff/setting-words.ts', 'utf8'))
  })
})
