import Link from 'next/link'

export const metadata = { title: 'Sign-in did not finish', robots: { index: false, follow: false } }
const WHY: Record<string, string> = {
  state: 'The sign-in took too long or was started in another tab. Start again.', hub: 'The sign-in service did not answer. Try again shortly.',
  second_step: 'Staff sign-in needs your second step. Turn it on in the Almash hub, then sign in again.', role: 'Your account has no role at AdRunners. Ask an Admin to add you.',
  suspended: 'Your AdRunners access is switched off. Ask an Admin.', token: 'The sign-in could not be verified. Start again.'
}
export default async function Denied({ searchParams }: { searchParams: Promise<{ why?: string }> }) {
  const why = (await searchParams).why ?? ''
  return (
    <main className="mx-auto max-w-lg px-4 py-24">
      <h1 className="font-display text-3xl font-extrabold text-black">Sign-in did not finish</h1>
      <p className="mt-4 text-mid">{WHY[why] ?? WHY.token}</p>
      <Link href="/sso/start" className="mt-6 inline-flex min-h-[48px] items-center rounded-xl bg-brand-dark px-6 font-semibold text-white">Sign in again</Link>
    </main>
  )
}
