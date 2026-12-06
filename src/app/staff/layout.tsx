import type { Metadata } from 'next'
import Link from 'next/link'
import { BugButton } from '@/features/staff/Bug'
import { StaffGuide } from '@/features/guide-me/Help'
import { CallerPopup } from '@/features/staff/Phone'
import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { gateAllows } from '@almash/kit/learn'
import { learn, LEARN } from '@/features/learn/server'
import { door, requireStaff, ROLE_LABEL } from '@/server/staff'
import { WhatsNew } from '@/features/whats-new/WhatsNew'
import { TermsPopup, type TermsPending } from '@/features/choices/Popups'

export const dynamic = 'force-dynamic'
export const metadata: Metadata = { title: 'AdRunners staff', robots: { index: false, follow: false } }

// One staff portal; the pages a person sees depend on the role, and the database enforces it (app.door).
const NAV: Array<{ href: string; label: string; admin?: boolean; money?: boolean; sales?: boolean; roles?: string[] }> = [
  { href: '/staff', label: 'Overview' }, { href: '/staff/bookings', label: 'Slot requests' }, { href: '/staff/leads', label: 'Leads' }, { href: '/staff/unanswered', label: 'Unanswered' }, { href: '/staff/chat', label: 'Live chat' }, { href: '/staff/reviews', label: 'Reviews' }, { href: '/staff/incidents', label: 'Incidents' },
  { href: '/staff/todos', label: 'To do' }, { href: '/staff/approvals', label: 'Approvals' }, { href: '/staff/advertisers', label: 'Advertisers' }, { href: '/staff/data-checks', label: 'Details to fix' }, { href: '/staff/evidence', label: 'Fee evidence', money: true }, { href: '/staff/social', label: 'Content', sales: true }, { href: '/staff/promos', label: 'Promo codes' }, { href: '/staff/accounting', label: 'Accounting' }, { href: '/staff/reconciliation', label: 'Reconciliation', money: true }, { href: '/staff/distributors', label: 'Distributors', roles: ['admin', 'ops', 'finance'] }, { href: '/staff/referral-partners', label: 'Referral partners', roles: ['admin', 'sales', 'finance'] }, { href: '/staff/runs', label: 'Runs' }, { href: '/staff/phone', label: 'Texts and calls' }, { href: '/staff/visitors', label: 'Visitors' },
  { href: '/staff/alerts', label: 'Alerts' }, { href: '/staff/seo', label: 'SEO' }, { href: '/staff/logs', label: 'Logs' }, { href: '/staff/guide', label: 'Guide' }, { href: '/staff/academy', label: 'Academy' },
  { href: '/staff/notifications', label: 'Email choices' }, { href: '/staff/terms', label: 'Updated terms', admin: true }, { href: '/staff/settings', label: 'Settings', admin: true }, { href: '/staff/self-healing', label: 'Self-healing', admin: true }, { href: '/staff/academy-setup', label: 'Academy setup', admin: true }, { href: '/staff/deck', label: 'Investor deck', admin: true }, { href: '/staff/investors', label: 'Investors', admin: true }
]

export default async function StaffLayout({ children }: { children: React.ReactNode }) {
  // the page asked for, so sign-in brings the person back to it (it used to land on Overview)
  const path = (await headers()).get('x-path') ?? '/staff'
  const staff = await requireStaff(path)
  // Admin-only pages are closed here, before the page's loading shape streams, so other roles get a real redirect (307)
  if (staff.role !== 'admin' && NAV.some((n) => n.admin && (path === n.href || path.startsWith(`${n.href}/`)))) redirect('/staff')
  // the academy gate (off unless an Admin turns it on): until their path is passed, only the academy and the guide open
  if (!gateAllows(path, LEARN) && (await learn.gate(staff.id).catch(() => null))?.blocked) redirect(LEARN.academy)
  const alerts = await door<Array<{ read_at: string | null }>>(staff, 'staff_read', 'alerts').catch(() => [] as Array<{ read_at: string | null }>)
  const unread = alerts.filter((a) => !a.read_at).length
  const terms = await door<TermsPending | null>(staff, 'staff_read', 'terms_pending').catch(() => null)
  return (
    <div className="min-h-dvh bg-cream">
      <header className="border-b border-border bg-black text-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <Link href="/staff" className="font-display text-lg font-extrabold">Ad<span className="text-brand">Runners</span> <span className="text-sm font-semibold text-white/60">staff</span></Link>
          <div className="flex items-center gap-3 text-sm">
            <StaffGuide role={staff.role} />
            <span className="text-white/70">{ROLE_LABEL[staff.role]}</span>
            <WhatsNew />
            <form action="/sso/logout" method="post"><button className="min-h-[36px] rounded-lg border border-white/25 px-3 font-semibold">Sign out</button></form>
          </div>
        </div>
        {/* on a phone the menu is closed behind a button (CSS only: the checkbox is the state), so the page starts at its content */}
        <input id="staff-menu" type="checkbox" className="peer sr-only sm:hidden" aria-controls="staff-nav" />
        <label htmlFor="staff-menu" className="mx-4 mb-2 inline-flex min-h-[44px] cursor-pointer items-center rounded-lg border border-white/25 px-4 text-sm font-semibold text-white peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-white sm:hidden">Menu</label>
        <nav id="staff-nav" aria-label="Staff" className="staff-nav mx-auto max-w-7xl px-4 max-sm:hidden peer-checked:max-sm:block">
          <ul className="flex flex-wrap gap-1 pb-2 text-sm font-semibold">
            {NAV.filter((n) => (!n.admin || staff.role === 'admin') && (!n.money || staff.role === 'admin' || staff.role === 'finance') && (!n.sales || staff.role === 'admin' || staff.role === 'sales') && (!n.roles || n.roles.includes(staff.role)) && (n.href !== '/staff/accounting' || staff.role === 'admin' || staff.role === 'finance')).map((n) => (
              <li key={n.href}><Link href={n.href} className="inline-flex min-h-[40px] items-center justify-center text-center whitespace-normal sm:whitespace-nowrap rounded-lg px-3 text-white/80 hover:bg-white/10 hover:text-white">{n.label}{n.href === '/staff/alerts' && unread > 0 ? <span className="ml-1.5 rounded-full bg-brand-dark px-1.5 text-xs text-white">{unread}</span> : null}</Link></li>
            ))}
          </ul>
        </nav>
      </header>
      <TermsPopup terms={terms} />
      <main className="staff-main mx-auto max-w-7xl px-4 py-8">{children}</main>
      <footer className="mx-auto max-w-7xl px-4 pb-10"><BugButton /></footer>
      <CallerPopup canWrite={staff.role !== 'finance'} />
    </div>
  )
}
