import Link from 'next/link'
import { SSO_DENIED as WHY } from '@/features/staff/sso-words'

export const metadata = { title: 'Sign-in did not finish', robots: { index: false, follow: false } }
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
