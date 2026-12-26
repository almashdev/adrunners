import { saveChoices } from '@/server/actions/choices'
import { SelfForm } from './SelfForm'
import { field } from './styles'

export interface NotifyView {
  audience: string
  profile: { cadence: 'instant' | 'daily' | 'weekly'; quiet_on: boolean; quiet_from: number; quiet_until: number }
  topics: Array<{ topic: string; label: string; hint: string; locked: boolean; channels: string[]; on: Record<string, boolean> }>
}
const CH: Record<string, string> = { email: 'Email', push: 'Phone alert', text: 'Text' }
const hhmm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
const tick = 'h-5 w-5 accent-[var(--brand)]'

/** One person's choices: each topic by channel, the pace (at once or a digest) and quiet hours. Notices about security,
 *  agreements, money and booking confirmations are shown but cannot be switched off. */
export function NotifyChoices({ view, as, token }: { view: NotifyView; as: 'token' | 'account' | 'staff'; token?: string }) {
  const channels = ['email', 'push', 'text'].filter((c) => view.topics.some((t) => t.channels.includes(c)))
  return (
    <section className="min-w-0 rounded-2xl border border-border bg-white p-4 sm:p-6" data-testid={`notify-${view.audience}`}>
      <SelfForm run={saveChoices} label="Save my choices" fields={{ _as: as, ...(token ? { _token: token } : {}) }}>
        <div role="region" aria-label="Topics" tabIndex={0} className="overflow-x-auto">
          <table className="w-full text-sm max-sm:block">
            <caption className="sr-only">What we send you, by topic and by channel</caption>
            <thead className="max-sm:sr-only"><tr className="bg-cream text-left"><th scope="col" className="p-3">Topic</th>{channels.map((c) => <th key={c} scope="col" className="whitespace-nowrap p-3 text-center">{CH[c]}</th>)}</tr></thead>
            <tbody className="max-sm:block">
              {view.topics.map((t) => (
                <tr key={t.topic} className="border-t border-border align-top max-sm:flex max-sm:flex-wrap max-sm:gap-x-6 max-sm:py-3 max-sm:first:border-t-0">
                  <th scope="row" className="p-3 text-left font-normal max-sm:basis-full max-sm:p-0"><span className="block font-semibold text-black">{t.label}</span><span className="block text-mid">{t.hint}</span>{t.locked && <span className="mt-1 block text-xs text-mid">Always on: we must be able to reach you about this.</span>}</th>
                  {channels.map((c) => (
                    <td key={c} className={`p-3 text-center max-sm:p-0 ${t.channels.includes(c) ? '' : 'max-sm:hidden'}`}>
                      {t.channels.includes(c)
                        ? <label className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-2"><span className="sr-only">{t.label} by {CH[c]!.toLowerCase()}</span><input type="checkbox" role="switch" name={`t_${t.topic}_${c}`} defaultChecked={t.locked || t.on[c] !== false} disabled={t.locked} className="switch" /><span aria-hidden="true" className="font-medium text-black sm:hidden">{CH[c]}</span></label>
                        : <span aria-hidden="true">&middot;</span>}
                    </td>))}
                </tr>))}
            </tbody>
          </table>
        </div>
        <fieldset className="min-w-0"><legend className="mb-2 font-semibold text-black">How often</legend>
          <div className="flex flex-wrap gap-x-6 gap-y-1">
            {([['instant', 'At once'], ['daily', 'One email a day'], ['weekly', 'One email a week (Monday)']] as const).map(([v, l]) => (
              <label key={v} className="inline-flex min-h-[44px] items-center gap-2"><input type="radio" name="cadence" value={v} defaultChecked={view.profile.cadence === v} className={tick} />{l}</label>))}
          </div>
          <p className="mt-1 text-sm text-mid">A digest holds the emails you may switch off. Receipts, security notices and anything urgent still come at once.</p>
        </fieldset>
        <fieldset className="min-w-0"><legend className="mb-2 font-semibold text-black">Quiet hours (Toronto time)</legend>
          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex min-h-[44px] items-center gap-2"><input type="checkbox" role="switch" name="quiet_on" defaultChecked={view.profile.quiet_on} className="switch" />No texts or phone alerts</label>
            <label className="inline-flex items-center gap-2">from <input type="time" name="quiet_from" defaultValue={hhmm(view.profile.quiet_from)} className={`${field} w-auto`} /></label>
            <label className="inline-flex items-center gap-2">until <input type="time" name="quiet_until" defaultValue={hhmm(view.profile.quiet_until)} className={`${field} w-auto`} /></label>
          </div>
        </fieldset>
      </SelfForm>
    </section>
  )
}
