import type { Metadata } from 'next'
import { Suspense } from 'react'
import { AlertsStopped } from '@/features/alerts/BrowserAlerts'
import { BugReport } from '@/features/staff/BugReport'
import { StaffGuide } from '@/features/guide-me/Help'
import { CallerPopup } from '@/features/staff/Phone'
import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { VoiceEnhancer } from '@almash/kit/dictation/enhancer'
import { gateAllows } from '@almash/kit/learn'
import { learn, LEARN } from '@/features/learn/server'
import { webPushKeys } from '@/integrations/push'
import { door, requireStaff, ROLE_LABEL } from '@/server/staff'
import { WhatsNew } from '@/features/whats-new/WhatsNew'
import { TermsPopup, type TermsPending } from '@/features/choices/Popups'
import { PageSeen } from '@almash/kit/alerts/seen'
import { SortPrefs } from '@almash/kit/list/tools'
import '@almash/kit/list/list.css'
import { sortsOf } from '@/server/list-sorts'
import { alertsSeen } from '@/server/actions/alerts-seen'
import { Shell } from '@/features/staff/Shell'
import { FileTray } from '@/features/uploads/Trays'
import { SignOutForm } from '@/features/uploads/SignOutForm'
import { TOOL } from '@/features/staff/tool'
import { groupsFor, roleBlocked } from '@/features/staff/nav'

export const dynamic = 'force-dynamic'
export const metadata: Metadata = { title: 'AdRunners staff', robots: { index: false, follow: false } }

// One staff portal; the pages a person sees depend on the role, and the database enforces it (app.door). The menu: src/features/staff/nav.ts.

export default async function StaffLayout({ children }: { children: React.ReactNode }) {
  // the page asked for, so sign-in brings the person back to it (it used to land on Overview)
  const path = (await headers()).get('x-path') ?? '/staff'
  const staff = await requireStaff(path)
  // pages for Admin, or for Sales and Admin, are closed here, before the page's loading shape streams, so other roles get a real redirect (307)
  if (roleBlocked(staff.role, path)) redirect('/staff')
  // the academy gate (off unless an Admin turns it on): until their path is passed, only the academy and the guide open
  if (!gateAllows(path, LEARN) && (await learn.gate(staff.id).catch(() => null))?.blocked) redirect(LEARN.academy)
  // what waits behind each page; a failed read leaves the menu without numbers
  const [counts, terms, sorts] = await Promise.all([door<Record<string, number>>(staff, 'staff_read', 'nav_counts').catch(() => ({} as Record<string, number>)),
    door<TermsPending | null>(staff, 'staff_read', 'terms_pending').catch(() => null), sortsOf(staff.id)])
  const publicKey = webPushKeys()?.publicKey
  return (
    <Shell groups={groupsFor(staff.role, counts)} roleLabel={ROLE_LABEL[staff.role]} tools={<>
      <StaffGuide role={staff.role} />
      <WhatsNew />
      <BugReport />
      <SignOutForm action="/sso/logout"><button className={TOOL}>Sign out</button></SignOutForm>
    </>}>
      <Suspense><PageSeen seen={alertsSeen} unread={counts['/staff/alerts'] ?? 0} /></Suspense>
      <TermsPopup terms={terms} />
      {publicKey && <AlertsStopped as="staff" publicKey={publicKey} />}
      <SortPrefs saved={sorts}>{children}</SortPrefs>
      <FileTray as="staff" user={staff.id} />
      <VoiceEnhancer buttonClass="min-h-[44px] rounded-lg border border-border bg-white px-3 text-sm font-semibold text-black" />
      <CallerPopup canWrite={staff.role !== 'finance'} />
    </Shell>
  )
}
