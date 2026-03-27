'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { createBrowserClient } from '@/lib/supabase/client'

const navItems = [
  { href: '/account', label: 'Dashboard', exact: true },
  { href: '/account/inventory', label: 'Browse Inventory' },
  { href: '/account/order', label: 'Place Order' },
  { href: '/account/campaigns', label: 'Campaigns' },
  { href: '/account/quotes', label: 'Quotes' },
  { href: '/account/invoices', label: 'Invoices' },
  { href: '/account/settings', label: 'Settings' },
]

export default function AccountNav({ email }: { email: string }) {
  const pathname = usePathname()

  const handleLogout = async () => {
    const supabase = createBrowserClient()
    await supabase.auth.signOut()
    window.location.href = '/account/login'
  }

  return (
    <nav className="border-b border-border bg-black">
      <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8">
        <div className="flex h-14 items-center justify-between">
          <div className="flex items-center gap-1 overflow-x-auto">
            <span className="mr-3 font-display text-sm font-bold text-white whitespace-nowrap">
              AdRunners
            </span>
            {navItems.map((item) => {
              const active = item.exact ? pathname === item.href : pathname.startsWith(item.href)
              return (
                <Link key={item.href} href={item.href}
                  className={`whitespace-nowrap rounded px-3 py-1.5 text-xs font-medium transition ${
                    active ? 'bg-orange text-white' : 'text-white/70 hover:text-white'
                  }`}>
                  {item.label}
                </Link>
              )
            })}
          </div>
          <div className="flex items-center gap-3 ml-4">
            <span className="hidden text-xs text-white/40 sm:block truncate max-w-[140px]">{email}</span>
            <button onClick={handleLogout} className="whitespace-nowrap text-xs text-white/50 hover:text-white">
              Logout
            </button>
          </div>
        </div>
      </div>
    </nav>
  )
}
