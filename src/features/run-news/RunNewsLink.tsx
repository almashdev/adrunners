import { BellRing } from 'lucide-react'
import Link from 'next/link'
import type { SiteData } from '@/lib/site-types'

/** "Email me new dates", where people look for a date. Nothing while the emails are not open. */
export const RunNewsLink = ({ site, area }: { site: SiteData; area?: string }) => site.settings.run_news_open !== true ? null : (
  <Link href={`/run-news${area ? `?area=${area}` : ''}`} prefetch={false} className="mt-4 inline-flex min-h-[44px] items-center gap-2 font-semibold text-brand-dark underline underline-offset-4"><BellRing aria-hidden="true" className="size-5" />Email me new dates</Link>)
