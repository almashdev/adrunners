import type { Metadata } from 'next'
import Link from 'next/link'
import { BugReport } from '@/features/staff/BugReport'
import { StaffGuide } from '@/features/guide-me/Help'
import { CallerPopup } from '@/features/staff/Phone'
import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { VoiceEnhancer } from '@almash/kit/dictation/enhancer'
import { gateAllows } from '@almash/kit/learn'
import { learn, LEARN } from '@/features/learn/server'
import { door, requireStaff, ROLE_LABEL } from '@/server/staff'
import { WhatsNew } from '@/features/whats-new/WhatsNew'
import { TermsPopup, type TermsPending } from '@/features/choices/Popups'
import { adminOnlyBlocked, navFor } from '@/features/staff/nav'

export const dynamic = 'force-dynamic'
export const metadata: Metadata = { title: 'AdRunners staff', robots: { index: false, follow: false } }

// One staff portal; the pages a person sees depend on the role, and the database enforces it (app.door). The menu: src/features/staff/nav.ts.

export default async function StaffLayout({ children }: { children: React.ReactNode }) {
  // the page asked for, so sign-in brings the person back to it (it used to land on Overview)
  const path = (await headers()).get('x-path') ?? '/staff'
  const staff = await requireStaff(path)
  // Admin-only pages are closed here, before the page's loading shape streams, so other roles get a real redirect (307)
  if (adminOnlyBlocked(staff.role, path)) redirect('/staff')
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
            <BugReport />
            <form action="/sso/logout" method="post"><button className="min-h-[36px] rounded-lg border border-white/25 px-3 font-semibold">Sign out</button></form>
          </div>
        </div>
        {/* on a phone the menu is closed behind a button (CSS only: the checkbox is the state), so the page starts at its content */}
        <input id="staff-menu" type="checkbox" className="peer sr-only sm:hidden" aria-controls="staff-nav" />
        <label htmlFor="staff-menu" className="mx-4 mb-2 inline-flex min-h-[44px] cursor-pointer items-center rounded-lg border border-white/25 px-4 text-sm font-semibold text-white peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-white sm:hidden">Menu</label>
        <nav id="staff-nav" aria-label="Staff" className="staff-nav mx-auto max-w-7xl px-4 max-sm:hidden peer-checked:max-sm:block">
          <ul className="flex flex-wrap gap-1 pb-2 text-sm font-semibold">
            {navFor(staff.role).map((n) => (
              <li key={n.href}><Link href={n.href} className="inline-flex min-h-[40px] items-center justify-center text-center whitespace-normal sm:whitespace-nowrap rounded-lg px-3 text-white/80 hover:bg-white/10 hover:text-white">{n.label}{n.href === '/staff/alerts' && unread > 0 ? <span className="ml-1.5 rounded-full bg-brand-dark px-1.5 text-xs text-white">{unread}</span> : null}</Link></li>
            ))}
          </ul>
        </nav>
      </header>
      <TermsPopup terms={terms} />
      <main className="staff-main mx-auto [&_.grid>*]:min-w-0 max-w-7xl px-4 py-8">{children}</main>
      <VoiceEnhancer buttonClass="min-h-[36px] rounded-lg border border-border px-3 text-sm font-semibold" />
      <CallerPopup canWrite={staff.role !== 'finance'} />
    </div>
  )
}
