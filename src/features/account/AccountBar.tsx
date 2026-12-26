'use client'

import { Bell, CalendarDays, Send, Settings } from 'lucide-react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'

// The foot of an account page on a phone: the same places as the tabs of the app (apps/adrunners-native/src/portals.tsx).
const PLACES = [['Your slots', '/account', CalendarDays], ['Request', '/request', Send], ['Updates', '/account#updates', Bell], ['Settings', '/account#details', Settings]] as const
export function AccountBar() {
  const here = usePathname() === '/account' ? 'Your slots' : 'Settings'
  return (
    <nav className="acbar" aria-label="Your account" data-testid="account-bar">
      {PLACES.map(([label, href, Icon]) => <Link key={label} href={href} aria-current={label === here ? 'page' : undefined}><Icon size={20} aria-hidden="true" />{label}</Link>)}
    </nav>
  )
}
