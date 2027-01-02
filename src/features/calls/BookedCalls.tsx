import Link from 'next/link'
import { formatPhone } from '@almash/kit/leads'
import { stop } from '@almash/kit/time'
import { Act } from '@/features/staff/Act'
import { CallButton } from '@/features/staff/CallButton'
import { sbtn2, sinput } from '@/features/staff/styles'
import { Panel, Records } from '@/features/staff/ui'
import { callTime } from '@/lib/clock'
import { callOutcome, WEEK, type StaffCalls } from './model'

/** The calls people booked, the next one first, and the weekly hours they pick from. Staff make the call from the shared line. */
export function BookedCalls({ data, open }: { data: StaffCalls; open?: string }) {
  const next = data.calls.filter((c) => c.status === 'booked'), past = data.calls.filter((c) => c.status !== 'booked'), { hours } = data
  const set = WEEK.filter(([d]) => hours.days[d])
  return (
    <div className="mb-5"><Panel title="Booked calls">
      {next.length === 0 ? <p className="text-sm text-mid">No call is booked. People pick a time from their request page, or from the link you send on a lead.</p> : (
        <Records id="booked-calls" className="divide-y divide-border" testId="booked-calls">{next.map((c) => (
          <li key={c.id} id={`call-${c.id}`} className={`rounded-lg px-2 py-3 ${c.id === open ? 'bg-brand-light' : ''}`}>
            <p className="font-semibold text-black">{c.over ? `${stop(callTime(c.starts_at))} Say how it went` : callTime(c.starts_at)}</p>
            <p className="text-sm text-black"><Link href={c.url} className="font-medium text-brand-dark underline underline-offset-2">{c.name ?? 'Somebody'}{c.number ? `, ${c.number}` : ''}</Link>{c.phone ? `, ${formatPhone(c.phone.replace(/^\+1/, ''))}` : ''}{c.kind === 'distributor' ? '. Wants to deliver for us' : ''}</p>
            {c.about && <p className="mt-1 whitespace-pre-wrap text-sm text-mid">{c.about}</p>}
            <div className="mt-2 flex flex-wrap items-center gap-2"><CallButton kind="call" id={c.id} className={sbtn2} />
              {c.over && <><Act action="call_act" hidden={{ id: c.id, what: 'done' }} label="We spoke" quiet /><Act action="call_act" hidden={{ id: c.id, what: 'missed' }} label="Nobody answered" quiet /></>}</div>
            {!c.over && <details><summary className="min-h-[44px] cursor-pointer py-2.5 text-sm font-semibold text-brand-dark">Cancel this call</summary><Act action="call_act" hidden={{ id: c.id, what: 'cancel' }} label="Cancel and tell them" quiet className="space-y-2 text-sm">
              <label className="block font-semibold" htmlFor={`why-${c.id}`}>Why (they read this)</label><input id={`why-${c.id}`} name="reason" required minLength={3} maxLength={300} className={sinput} /></Act></details>}
          </li>))}</Records>)}
      {past.length > 0 && <details className="mt-2"><summary className="min-h-[44px] cursor-pointer py-2.5 text-sm font-semibold text-brand-dark">Settled this week ({past.length})</summary>
        <ul className="divide-y divide-border text-sm">{past.map((c) => <li key={c.id} className="flex flex-wrap justify-between gap-x-4 py-2"><span className="text-black">{c.name ?? 'Somebody'}, {callTime(c.starts_at)}</span><span className="text-mid">{callOutcome(c)}</span></li>)}</ul></details>}
      <details className="mt-2" data-testid="call-hours"><summary className="min-h-[44px] cursor-pointer py-2.5 text-sm font-semibold text-brand-dark">Hours when people can book</summary>
        {data.can_set ? <Act action="call_hours_set" label="Save the hours" className="space-y-3 text-sm">
          <p className="text-mid">Toronto time. Leave a day empty for no calls that day; leave every day empty to switch booking off. Calls that are booked already stay.</p>
          {WEEK.map(([d, name]) => <div key={d} className="grid grid-cols-2 items-center gap-2 sm:max-w-md sm:grid-cols-[6.5rem_1fr_1fr]"><span className="col-span-2 font-semibold text-black sm:col-span-1">{name}</span>
            <input type="time" name={`d${d}_from`} defaultValue={hours.days[d]?.[0] ?? ''} aria-label={`${name} from`} className={sinput} /><input type="time" name={`d${d}_to`} defaultValue={hours.days[d]?.[1] ?? ''} aria-label={`${name} to`} className={sinput} /></div>)}
          <div className="sm:max-w-md"><label className="block font-semibold text-black" htmlFor="call-minutes">How long one call is</label><select id="call-minutes" name="minutes" defaultValue={String(hours.minutes)} className={sinput}>{[15, 20, 30].map((m) => <option key={m} value={m}>{m} minutes</option>)}</select></div>
          <div className="sm:max-w-md"><label className="block font-semibold text-black" htmlFor="call-off">Days off (one on each line, as 2027-02-15)</label><textarea id="call-off" name="off" rows={3} defaultValue={hours.off.join('\n')} className={`${sinput} py-2`} /></div>
        </Act> : <p className="text-sm text-black">{set.length ? set.map(([d, name]) => `${name} ${hours.days[d]!.join(' to ')}`).join(', ') : 'No hours are set, so nobody can book a call.'}. Sales and Admins change them.</p>}</details>
    </Panel></div>)
}
