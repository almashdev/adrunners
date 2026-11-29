'use client'

import { useEffect, useState } from 'react'
import { recoverInBrowser } from '@/lib/client-error/recover'

// The error page says whose problem it is (ours) and what to do, and tells us what broke (words only, no personal data).
export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  // a page of an older deploy or a busy server reloads once by itself and is not reported (the reference platform's Release 46)
  const [reloading] = useState(() => recoverInBrowser(error))
  useEffect(() => {
    if (reloading) return
    void fetch('/api/client-error', { method: 'POST', headers: { 'content-type': 'application/json' }, keepalive: true,
      body: JSON.stringify({ message: error.message || 'Page error', digest: error.digest, path: window.location.pathname }) }).catch(() => undefined)
  }, [error, reloading])
  if (reloading) return (
    <main className="mx-auto flex min-h-dvh max-w-xl flex-col justify-center px-4 py-16" role="status">
      <h1 className="font-display text-3xl font-extrabold tracking-tight text-black">Loading the latest version</h1>
      <p className="mt-4 text-mid">One moment, the page reloads by itself.</p>
    </main>
  )
  return (
    <main data-testid="error-panel" className="mx-auto flex min-h-dvh max-w-xl flex-col justify-center px-4 py-16">
      <h1 className="font-display text-3xl font-extrabold tracking-tight text-black">Something went wrong on our side</h1>
      <p className="mt-4 text-mid">This is our problem, not yours. Nothing you typed was lost on other pages. Try again, and if it keeps happening, email us.</p>
      <div className="mt-6 flex flex-wrap gap-3">
        <button type="button" onClick={reset} className="inline-flex min-h-[48px] items-center rounded-xl bg-brand-dark px-6 font-semibold text-white hover:bg-brand-deep">Try again</button>
        {/* a full page load on purpose: after an error the app state is not trusted */}
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
        <a href="/" className="inline-flex min-h-[48px] items-center rounded-xl border border-border bg-white px-6 font-semibold text-black">Back to the AdRunners home page</a>
      </div>
    </main>
  )
}
