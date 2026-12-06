'use client'

import Image from 'next/image'
import Link from 'next/link'
import { MotionToggle } from './MotionToggle'
import { setting } from '@/lib/site-types'
import { useSite } from './SiteContext'

const footerLinks = [
  { href: '/how-it-works', label: 'How It Works' },
  { href: '/#why-adrunners', label: 'Why AdRunners' },
  { href: '/#areas', label: 'Areas' },
  { href: '/#calculator', label: 'Calculator' },
  { href: '/request', label: 'Request a Slot' },
  { href: '/contact', label: 'Contact' },
  { href: '/blog', label: 'Blog' },
  { href: '/areas', label: 'All Areas' },
  { href: '/pricing', label: 'Pricing Guide' },
  { href: '/bundles', label: 'Bundles' },
  { href: '/about', label: 'About' },
  { href: '/faq', label: 'FAQ' },
  { href: '/guide', label: 'Advertiser Guide' },
  { href: '/sign-in', label: 'Your Account' },
  { href: '/careers', label: 'Careers' },
  { href: '/partners', label: 'Referral Program' },
  { href: '/privacy', label: 'Privacy' },
  { href: '/terms', label: 'Terms' },
  { href: '/notes', label: 'Notes' },
  { href: '/cancellation', label: 'Cancellation policy' },
]

export function Footer() {
  const phone = setting(useSite().site, 'phone')
  const year = new Date().getFullYear()
  const digits = phone.replace(/[^\d+]/g, '')
  return (
    <footer className="border-t border-white/5 bg-[#080808] py-10">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-center justify-between gap-5">

          {/* Logo */}
          <Link href="/" className="group flex items-center transition-opacity hover:opacity-80"><span className="sr-only">AdRunners home</span>
            <Image
              src="/logo-white.svg"
              alt="AdRunners"
              width={160}
              height={40}
              className="h-8 w-auto object-contain"
            />
          </Link>

          {/* Links */}
          <div className="flex flex-wrap items-center gap-6">
            {footerLinks.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className="text-sm text-white/60 transition-colors hover:text-white/90"
              >
                {link.label}
              </Link>
            ))}
          </div>

          {/* Contact + Copyright */}
          <div className="flex flex-col items-end gap-1">
            {digits && (
              <a href={`tel:${digits}`} className="text-sm text-white/60 transition-colors hover:text-white/90">
                {phone}
              </a>
            )}
            <p className="text-sm text-white/55">
              © {year} AdRunners. All rights reserved.
            </p>
            <div className="text-white/70"><MotionToggle /></div>
          </div>
        </div>
      </div>
    </footer>
  )
}
