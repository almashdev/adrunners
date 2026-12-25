'use client'
import '@almash/kit/guide-me/guide-me.css'
import { GuideMe } from '@almash/kit/guide-me/coach'
import { FLOWS } from './flows'

// Guide me (0042, as the Almash site has it): in the staff header for each role's workflows, and in the advertiser's
// account for theirs (the run is kept for the signed-in person by /api/guide-me).
const BASES = ['']
export function StaffGuide({ role }: { role: string }) {
  return <GuideMe flows={FLOWS} portal="staff" admin={role === 'admin'} functions={[role]} bases={BASES} buttonClass="inline-flex items-center gap-1.5 min-h-[36px] rounded-lg border border-white/25 px-3 font-semibold" quietClass="min-h-[36px] rounded-lg border border-white/25 px-3 font-semibold" />
}
export function AdvertiserGuide() {
  return <GuideMe flows={FLOWS} portal="account" people="advertiser" bases={BASES} endpoint="/api/guide-me?as=advertiser" buttonClass="text-sm font-semibold text-brand-dark underline underline-offset-2" quietClass="text-sm text-brand-dark underline underline-offset-2" />
}
