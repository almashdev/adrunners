import { meta } from '@/lib/page-meta'

export const metadata = meta({ title: 'Your Statement and Documents', description: 'Distributors open their AdRunners statement and documents with the private link in their email.', path: '/my-statement', noindex: true })

// Where a phone alert about a document leads outside the app, and a link that lost its key: it says how to get in.
export default function MyStatementStart() {
  return (
    <main className="flex min-h-dvh items-center bg-cream px-4">
      <div className="mx-auto max-w-md">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/logo.svg" alt="AdRunners" className="mb-6 h-8 w-auto" />
        <div className="rounded-2xl border border-border bg-white p-6">
        <h1 className="font-display text-2xl font-extrabold text-black">Your statement and documents</h1>
        <p className="mt-2 text-mid">Open the link in our newest email to you. It opens your statement, your documents and your routes. Lost it? Reply to any of our emails and we send a new one.</p>
        </div>
      </div>
    </main>
  )
}
