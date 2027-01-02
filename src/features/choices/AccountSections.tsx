import Link from 'next/link'
import { AlertsStopped } from '@/features/alerts/BrowserAlerts'
import { PostalInput } from '@/features/forms/AddressFill'
import { btn, card, h2 } from '@/features/site/Page'
import { webPushKeys } from '@/integrations/push'
import { currentAccount } from '@/server/account'
import { saveExtras } from '@/server/actions/choices'
import { rpc } from '@/server/db'
import { dollarsCents } from '@/lib/money'
import { DataChecks, TermsPopup, type DataCheck, type TermsPending } from './Popups'
import { SelfForm } from './SelfForm'
import { field } from './styles'

/** The top of an account page: the updated terms, alerts that stopped, then the details to fix. Nothing for a visitor. */
export async function AccountTop() {
  const a = await currentAccount()
  if (!a) return null
  const [terms, checks] = await Promise.all([
    rpc<TermsPending | null>('advertiser_terms', { p_auth: a.authId }).catch(() => null),
    rpc<DataCheck[]>('advertiser_data_checks', { p_auth: a.authId }).catch(() => [] as DataCheck[])
  ])
  const publicKey = webPushKeys()?.publicKey
  return <><TermsPopup terms={terms} />{publicKey && <AlertsStopped as="advertiser" publicKey={publicKey} />}<DataChecks checks={checks} /></>
}

interface Rewards { on: boolean; birthday_cents: number; credits: Array<{ code: string; label: string; cents: number; ends_at: string | null; used: boolean }>; birthday: { month: number; day: number } | null; postal_code: string | null }
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

/** Rewards (the birthday credit, redeemed with one button), business details for the data checks, email choices and the data export. */
export async function AccountMore() {
  const a = await currentAccount()
  if (!a) return null
  const r = await rpc<Rewards>('advertiser_rewards', { p_auth: a.authId }).catch(() => null)
  return (
    <>
      {r?.on && (<>
        <h2 id="rewards" className={`${h2} mt-12`}>Rewards</h2>
        <div className={`${card} mt-4 max-w-2xl`} data-testid="account-rewards">
          {r.credits.filter((c) => !c.used && (!c.ends_at || new Date(c.ends_at) > new Date())).map((c) => (
            <div key={c.code} className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
              <p className="text-sm text-black"><strong>{dollarsCents(c.cents)} {c.label.toLowerCase()}</strong><br /><span className="text-mid">Code {c.code}{c.ends_at ? `, use it by ${new Date(c.ends_at).toLocaleDateString('en-CA', { month: 'long', day: 'numeric', timeZone: 'America/Toronto' })}` : ''}</span></p>
              <Link href={`/request?promo=${encodeURIComponent(c.code)}`} className={btn}>Use my credit</Link>
            </div>))}
          <p className="mb-3 text-sm text-mid">{r.birthday ? `Your birthday is on file (${MONTHS[r.birthday.month - 1]} ${r.birthday.day}). We send you a ${dollarsCents(r.birthday_cents)} credit each year.` : `Tell us your birthday (month and day only) and we send you a ${dollarsCents(r.birthday_cents)} credit each year.`}</p>
          <SelfForm run={saveExtras} label="Save" className="space-y-3" fields={{ postal_code: r.postal_code ?? '' }}>
            <div className="flex flex-wrap gap-3">
              <label className="text-sm font-semibold text-black">Month<br /><select name="birth_month" defaultValue={r.birthday?.month ?? ''} className={`${field} w-auto`}><option value="">Not set</option>{MONTHS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}</select></label>
              <label className="text-sm font-semibold text-black">Day<br /><input name="birth_day" type="number" min={1} max={31} defaultValue={r.birthday?.day ?? ''} className={`${field} w-24`} /></label>
            </div>
          </SelfForm>
        </div></>)}
      <h2 className={`${h2} mt-12`}>Business address</h2>
      <div className={`${card} mt-4 max-w-2xl`}>
        <SelfForm run={saveExtras} label="Save" className="space-y-3" fields={{ birth_month: r?.birthday ? String(r.birthday.month) : '', birth_day: r?.birthday ? String(r.birthday.day) : '' }}>
          <label className="block text-sm font-semibold text-black">Business postal code<br /><PostalInput name="postal_code" defaultValue={r?.postal_code ?? ''} className={`${field} mt-1 sm:w-48`} /></label>
        </SelfForm>
      </div>
      <h2 className={`${h2} mt-12`}>Email choices and your data</h2>
      <div className={`${card} mt-4 flex max-w-2xl flex-wrap items-center gap-4`}>
        <Link href="/account/notifications" className={btn}>Choose what we send you</Link>
        <a href="/api/account/export" className="text-sm font-semibold text-brand-dark underline underline-offset-2" download>Download my data</a>
      </div>
    </>
  )
}
