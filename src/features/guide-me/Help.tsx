'use client'
import '@almash/kit/guide-me/guide-me.css'
import { GuideMe } from '@almash/kit/guide-me/coach'
import { TOOL } from '@/features/staff/tool'
import { qbtn } from '@/features/choices/styles'
import { FLOWS } from './flows'

// Guide me (0042, as the Almash site has it): in the staff header for each role's workflows, and in the advertiser's
// account for theirs (the run is kept for the signed-in person by /api/guide-me).
const BASES = ['']
export function StaffGuide({ role }: { role: string }) {
  return <GuideMe flows={FLOWS} portal="staff" admin={role === 'admin'} functions={[role]} bases={BASES} buttonClass={TOOL} quietClass={TOOL} />
}
export function AdvertiserGuide() {
  return <GuideMe flows={FLOWS} portal="account" people="advertiser" bases={BASES} endpoint="/api/guide-me?as=advertiser" buttonClass={qbtn} quietClass="text-sm text-brand-dark underline underline-offset-2" />
}
