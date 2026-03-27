'use client'

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'

const navItems = [
  { href: '/admin/dashboard', label: 'Dashboard' },
  { href: '/admin/campaigns', label: 'Campaigns' },
  { href: '/admin/inventory', label: 'Inventory' },
  { href: '/admin/zones', label: 'Zones' },
  { href: '/admin/bundles', label: 'Bundles' },
  { href: '/admin/pricing', label: 'Pricing' },
  { href: '/admin/quotes', label: 'Quotes' },
  { href: '/admin/invoices', label: 'Invoices' },
  { href: '/admin/clients', label: 'Clients' },
]

export default function AdminNav() {
  const pathname = usePathname()
  const router = useRouter()

  const handleLogout = async () => {
    await fetch('/api/admin/logout', { method: 'POST' })
    window.location.href = '/admin/login'
  }

  if (pathname === '/admin/login') return null

  return (
    <nav className="border-b border-border bg-black">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex h-14 items-center justify-between">
          <div className="flex items-center gap-1 overflow-x-auto">
            <span className="mr-3 font-display text-sm font-bold text-white whitespace-nowrap">
              AR Admin
            </span>
            {navItems.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className={`whitespace-nowrap rounded px-3 py-1.5 text-xs font-medium transition ${
                  pathname.startsWith(item.href)
                    ? 'bg-orange text-white'
                    : 'text-white/70 hover:text-white'
                }`}
              >
                {item.label}
              </Link>
            ))}
          </div>
          <button
            onClick={handleLogout}
            className="ml-4 whitespace-nowrap text-xs text-white/50 hover:text-white"
          >
            Logout
          </button>
        </div>
      </div>
    </nav>
  )
}
