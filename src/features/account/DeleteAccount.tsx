'use client'

import { useActionState } from 'react'
import { endChat } from '@/features/chat/chat-key'
import { deleteAccount, type FormState } from '@/server/actions/account'

const start: FormState = { ok: true, message: '' }

/** Delete my account: the person types DELETE to confirm. A refusal (a paid run not delivered yet) is shown in words. */
export function DeleteAccount() {
  // a refusal comes back with words; a deleted account leaves for the home page, and its chat goes from this device with it (the database closes it too)
  const [s, run, pending] = useActionState((was: FormState, form: FormData) => deleteAccount(was, form).catch((gone) => { endChat(); throw gone }), start)
  return (
    <form action={run} className="space-y-3" data-testid="delete-account">
      <p className="text-sm text-black">This erases your name, email address, phone number and saved card, cancels your open requests and signs you out. Past payments stay on record without your name, as tax law asks.</p>
      <div><label htmlFor="confirm-delete" className="block text-sm font-semibold text-black">Type DELETE to confirm</label>
        <input id="confirm-delete" name="confirm" required maxLength={20} autoComplete="off" className="mt-1 min-h-[48px] w-full max-w-[220px] rounded-xl border border-border bg-white px-3 text-black" /></div>
      <button type="submit" disabled={pending} title={pending ? 'One moment: this is still working.' : undefined} className="inline-flex min-h-[48px] items-center rounded-xl border border-red-300 bg-white px-6 font-semibold text-red-800 hover:border-red-500 disabled:opacity-60">{pending ? 'Deleting' : 'Delete my account'}</button>
      {s.message && <p role="alert" className="text-sm font-semibold text-red-700">{s.message}</p>}
    </form>
  )
}
