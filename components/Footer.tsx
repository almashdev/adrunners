import Image from 'next/image'
import Link from 'next/link'

const footerLinks = [
  { href: '/#how-it-works', label: 'How It Works' },
  { href: '/#why-adrunners', label: 'Why AdRunners' },
  { href: '/#areas', label: 'Areas' },
  { href: '/#calculator', label: 'Pricing' },
  { href: '/contact', label: 'Contact' },
]

export function Footer() {
  return (
    <footer className="border-t border-white/5 bg-[#080808] py-10">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-center justify-between gap-5">

          {/* Logo */}
          {/*
            LOGO: Once you extract the logo from the ZIP, replace the block below with:
            <Link href="/"><Image src="/logo-white.svg" alt="AdRunners" width={140} height={40} /></Link>
            (Use a white/inverted version of the logo for the dark footer background)
          */}
          <Link href="/" className="flex items-center gap-2.5 group">
            <div className="h-7 w-7 shrink-0 overflow-hidden rounded-md opacity-80 transition-opacity group-hover:opacity-100">
              <Image src="/icon.svg" alt="AdRunners" width={28} height={28} className="h-full w-full object-contain" />
            </div>
            <span className="font-display text-[1.1rem] font-[800] leading-none">
              <span className="text-white">Ad</span>
              <span className="text-orange">Runners</span>
            </span>
          </Link>

          {/* Links */}
          <div className="flex flex-wrap items-center gap-6">
            {footerLinks.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className="text-sm text-white/35 transition-colors hover:text-white/75"
              >
                {link.label}
              </Link>
            ))}
          </div>

          {/* Copyright */}
          <p className="text-sm text-white/20">
            © 2025 AdRunners. All rights reserved.
          </p>
        </div>
      </div>
    </footer>
  )
}
