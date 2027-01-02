'use client'

import { useActionState, useState } from 'react'
import { clockTo, weekdayDateTo } from '@almash/kit/time'
import { callAction } from '@/server/actions/calls'
import { byDay, type CallPage } from './model'

const start = { ok: true, message: '' }
const input = 'w-full rounded-xl border border-border bg-white px-3 text-base text-black'
const pick = 'flex min-h-[44px] cursor-pointer items-center justify-center rounded-xl border border-border bg-white px-1 whitespace-nowrap text-center text-sm font-semibold text-black has-[:checked]:border-brand-dark has-[:checked]:bg-brand-light has-[:checked]:text-brand-deep has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-brand-dark'

/** The booked call with its two ways out, or the available times. A time is picked in two taps: the day, then the hour. */
export function CallPicker({ token, page, btn }: { token: string; page: CallPage; /** the site's button look (Page.tsx reads the server) */ btn: string }) {
  const [s, run, pending] = useActionState(callAction, start)
  const [change, setChange] = useState<string | null>(null), [sure, setSure] = useState(false)
  const days = byDay(page.slots), [day, setDay] = useState(days[0]?.day ?? '')
  const times = (days.find((d) => d.day === day) ?? days[0])?.slots ?? [], booked = page.call, changing = change === (booked?.id ?? '') + (booked?.starts_at ?? '')
  const said = s.message && <p role={s.ok ? 'status' : 'alert'} className={`mt-4 text-base font-semibold ${s.ok ? 'text-emerald-800' : 'text-red-700'}`}>{s.message}</p>
  if (booked && !changing) return (
    <div>{said}
      <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-3">
        <a href={`/call/${token}/calendar`} className={btn} data-testid="call-calendar">Add to calendar</a>
        <button type="button" onClick={() => setChange(booked.id + booked.starts_at)} className="min-h-[44px] font-semibold text-black underline underline-offset-4">Change the time</button>
        <form action={run} onSubmit={() => setSure(false)}><input type="hidden" name="token" value={token} /><input type="hidden" name="do" value="cancel" />
          {/* two buttons, not one that changes: the tap that asks must never be the tap that sends */}
          {sure ? <button key="yes" disabled={pending} className="min-h-[44px] font-semibold text-red-700 underline underline-offset-4">{pending ? 'One moment' : 'Yes, cancel the call'}</button>
            : <button key="ask" type="button" onClick={() => setSure(true)} className="min-h-[44px] font-semibold text-black underline underline-offset-4">Cancel the call</button>}</form>
      </div></div>)
  if (!page.open) return <p className="mt-4 text-base text-black">This request is closed, so there is nothing to talk about here. Send us a new one and we call you about it.</p>
  if (!days.length) return <p className="mt-4 text-base text-black">Every time is taken right now. Look again tomorrow, or reply to our email and we set a time together.</p>
  return (
    <form action={run} className="mt-5 space-y-5" data-testid="call-form"><input type="hidden" name="token" value={token} />
      <fieldset><legend className="text-base font-semibold text-black">1. Pick a day</legend>
        <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">{days.map((d) => <label key={d.day} className={pick}><input type="radio" className="sr-only" checked={d.day === (day || days[0]!.day)} onChange={() => setDay(d.day)} />{weekdayDateTo(d.slots[0]!)}</label>)}</div></fieldset>
      <fieldset><legend className="text-base font-semibold text-black">2. Pick a time</legend><p className="text-sm text-mid">Toronto time. We plan {page.minutes} minutes.</p>
        <div className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-4">{times.map((t) => <label key={t} className={pick}><input type="radio" name="at" value={t} required className="sr-only" />{clockTo(t)}</label>)}</div></fieldset>
      <div><label htmlFor="call-phone" className="block text-base font-semibold text-black">3. The number we call</label>
        <input id="call-phone" name="phone" type="tel" autoComplete="tel" inputMode="tel" maxLength={32} required={!page.phone_end} className={`${input} mt-2 min-h-[48px]`} />
        {page.phone_end && <p className="mt-1 text-sm text-mid">Leave it empty and we call the number that ends in {page.phone_end}.</p>}</div>
      <div><label htmlFor="call-about" className="block text-base font-semibold text-black">What is it about? (you can leave it empty)</label><textarea id="call-about" name="about" rows={2} maxLength={500} defaultValue={booked?.about ?? ''} className={`${input} mt-2 py-2`} /></div>
      <div className="flex flex-wrap items-center gap-4"><button disabled={pending} className={btn}>{pending ? 'Saving' : booked ? 'Move the call' : 'Book the call'}</button>
        {booked && <button type="button" onClick={() => setChange(null)} className="min-h-[44px] font-semibold text-black underline underline-offset-4">Keep the time I have</button>}</div>
      {said}
    </form>)
}
