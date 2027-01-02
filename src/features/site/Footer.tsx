import Image from 'next/image'
import Link from 'next/link'
import { Mail, MapPin, Phone } from 'lucide-react'
import { phoneDigits, setting } from '@/lib/site-types'
import { siteData } from '@/server/site'
import { MotionToggle } from './MotionToggle'
import { CONTACT_COPY, footerGroups, OFFERS } from './home-copy'
import { Arrow, btn, wrap } from './Parts'

const link = 'inline-flex min-h-[40px] items-center text-[0.9375rem] text-white/70 underline-offset-4 transition-colors hover:text-white hover:underline'

export async function Footer() {
  const site = await siteData().catch(() => null)
  const phone = site ? setting(site, 'phone') : '', digits = site ? phoneDigits(site) : '', email = site ? setting(site, 'support_email') : ''
  return (
    <footer className="border-t border-white/10 bg-[#080808] text-white">
      <nav aria-label="What we do" className="border-b border-white/10" data-testid="offers"><div className={`${wrap} py-6`}>
        <h2 className="font-display text-sm font-bold text-white">What we do</h2>
        <ul className="mt-3 flex flex-wrap gap-2">{OFFERS.map((o) => <li key={o.href}><Link href={o.href} prefetch={false} className="inline-flex min-h-[44px] items-center rounded-xl border border-white/20 px-3.5 text-[0.9375rem] text-white/85 transition-colors hover:border-white/60 hover:text-white">{o.label}</Link></li>)}</ul>
      </div></nav>
      <div className={`${wrap} grid gap-x-8 gap-y-10 py-12 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,3fr)]`}>
        <div>
          <Link href="/" className="inline-flex min-h-[44px] items-center"><span className="sr-only">AdRunners home</span><Image src="/logo-white.svg" alt="" width={204} height={32} className="h-8 w-auto" /></Link>
          <p className="mt-3 max-w-xs text-[0.9375rem] leading-relaxed text-white/70">Door hangers and flyers, printed and delivered by hand. One business per industry on every run.</p>
          <ul className="mt-4">
            {digits && <li><a href={`tel:${digits}`} className={`${link} gap-2.5`}><Phone className="h-4 w-4" aria-hidden="true" />{phone}</a></li>}
            {email && <li><a href={`mailto:${email}`} className={`${link} gap-2.5 break-all`}><Mail className="h-4 w-4 shrink-0" aria-hidden="true" />{email}</a></li>}
            <li className={`${link} gap-2.5 hover:no-underline`}><MapPin className="h-4 w-4" aria-hidden="true" />{CONTACT_COPY.area}</li>
          </ul>
          <Link href="/request" className={`${btn} mt-4`}>Request a slot<Arrow /></Link>
        </div>
        <nav aria-label="Footer" className="grid grid-cols-2 gap-x-6 gap-y-8 sm:grid-cols-3 xl:grid-cols-5">
          {footerGroups(site?.settings.gift_cards_on === true, site?.settings.reviews_shown === true).map((g) => <div key={g.title} className="min-w-0"><h2 className="font-display text-sm font-bold text-white">{g.title}</h2><ul className="mt-2">{g.links.map((l) => <li key={l.href}><Link href={l.href} prefetch={false} className={link}>{l.label}</Link></li>)}</ul></div>)}
        </nav>
      </div>
      <div className="border-t border-white/10"><div className={`${wrap} footer-end flex flex-wrap items-center justify-between gap-x-6 gap-y-1 py-4 text-sm text-white/65`}><p>© {new Date().getFullYear()} AdRunners. All rights reserved.</p><MotionToggle /></div></div>
    </footer>
  )
}
