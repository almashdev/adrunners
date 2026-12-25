'use client'

import { useState } from 'react'

export function GiveBack({ token }: { token: string }) {
  const [s, setS] = useState<{ ask?: boolean; busy?: boolean; ok?: boolean; message?: string }>({})
  if (s.ok) return <p role="status" className="mt-4 text-base font-semibold text-emerald-800">{s.message}</p>
  async function leave() {
    setS({ ask: true, busy: true })
    const r = await fetch('/api/waitlist', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ leave: token }) }).then((x) => x.json()).catch(() => null) as { ok?: boolean; message?: string } | null
    setS({ ask: true, ok: !!r?.ok, message: r?.message ?? 'That did not save. Try again in a moment.' })
  }
  return (<div className="mt-3">
    <button type="button" disabled={s.busy} onClick={() => (s.ask ? void leave() : setS({ ask: true }))} className="inline-flex min-h-[44px] items-center font-semibold text-black underline underline-offset-4">{s.busy ? 'One moment' : s.ask ? 'Yes, give it to the next business' : 'I do not need it any more'}</button>
    {s.message && <p role="alert" className="text-sm font-semibold text-red-700">{s.message}</p>}</div>)
}
