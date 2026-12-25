import { meta } from '@/lib/page-meta'

export const metadata = meta({ title: 'Your Routes', description: 'Distributors open their AdRunners routes with the private link in their email.', path: '/my-routes', noindex: true })

// Where a phone alert leads outside the app, and a link that lost its key: it says how to get in.
export default function MyRoutesStart() {
  return (
    <main className="flex min-h-dvh items-center bg-cream px-4">
      <div className="mx-auto max-w-md">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/logo.svg" alt="AdRunners" className="mb-6 h-8 w-auto" />
        <div className="rounded-2xl border border-border bg-white p-6">
        <h1 className="font-display text-2xl font-extrabold text-black">Your routes</h1>
        <p className="mt-2 text-mid">Open the link in our newest email to you. It opens your routes and your pay statement. Lost it? Reply to any of our emails and we send a new one.</p>
        </div>
      </div>
    </main>
  )
}
