'use client'

import { useEffect } from 'react'

// The error page says whose problem it is (ours) and what to do, and tells us what broke (words only, no personal data).
export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    void fetch('/api/client-error', { method: 'POST', headers: { 'content-type': 'application/json' }, keepalive: true,
      body: JSON.stringify({ message: error.message || 'Page error', digest: error.digest, path: window.location.pathname }) }).catch(() => undefined)
  }, [error])
  return (
    <main className="mx-auto flex min-h-screen max-w-xl flex-col justify-center px-4 py-16">
      <h1 className="font-display text-3xl font-extrabold tracking-tight text-black">Something went wrong on our side</h1>
      <p className="mt-4 text-mid">This is our problem, not yours. Nothing you typed was lost on other pages. Try again, and if it keeps happening, email us.</p>
      <div className="mt-6 flex flex-wrap gap-3">
        <button type="button" onClick={reset} className="inline-flex min-h-[48px] items-center rounded-xl bg-brand px-6 font-semibold text-white hover:bg-brand-dark">Try again</button>
        {/* a full page load on purpose: after an error the app state is not trusted */}
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
        <a href="/" className="inline-flex min-h-[48px] items-center rounded-xl border border-border bg-white px-6 font-semibold text-black">Back to the AdRunners home page</a>
      </div>
    </main>
  )
}
