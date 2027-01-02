'use client'

import { startTransition, useActionState } from 'react'
import { phoneHidden } from './phone-hidden'
import { act, type ActState } from '@/server/actions/staff'

const start: ActState = { ok: true, message: '' }
/** A customer's number, or its last digits with a button that shows it and writes down who asked. */
export function PhoneNumber({ phone, kind, id }: { phone: string; kind: 'booking' | 'advertiser' | 'lead' | 'waitlist' | 'thread'; id: string }) {
  const [s, run, busy] = useActionState(act, start)
  if (!phoneHidden(phone)) return <>{phone}</>
  if (s.ok && s.message) return <span data-testid="phone-shown">{s.message}</span>
  const ask = () => { const f = new FormData(); f.set('_action', 'phone_show'); f.set('kind', kind); f.set('id', id); startTransition(() => run(f)) }
  return <span data-testid="phone-hidden">{phone}. <button type="button" disabled={busy} onClick={ask} className="min-h-[32px] font-semibold text-brand-dark underline underline-offset-2">{busy ? 'One moment' : 'Show the number'}</button>{!s.ok && <span role="alert" className="block text-sm font-semibold text-red-700">{s.message}</span>}</span>
}
