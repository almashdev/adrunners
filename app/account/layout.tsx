import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import AccountNav from './AccountNav'

export const metadata = { title: 'Account | AdRunners' }

export default async function AccountLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) redirect('/account/login')

  return (
    <div className="min-h-screen bg-cream">
      <AccountNav email={user.email ?? ''} />
      <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:px-8">{children}</main>
    </div>
  )
}
