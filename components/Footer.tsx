import Image from 'next/image'
import Link from 'next/link'

const footerLinks = [
  { href: '/#how-it-works', label: 'How It Works' },
  { href: '/#why-adrunners', label: 'Why AdRunners' },
  { href: '/#areas', label: 'Areas' },
  { href: '/#calculator', label: 'Pricing' },
  { href: '/contact', label: 'Contact' },
  { href: '/blog', label: 'Blog' },
]

export function Footer() {
  return (
    <footer className="border-t border-white/5 bg-[#080808] py-10">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-center justify-between gap-5">

          {/* Logo */}
          <Link href="/" className="group flex items-center transition-opacity hover:opacity-80">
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
                className="text-sm text-white/35 transition-colors hover:text-white/75"
              >
                {link.label}
              </Link>
            ))}
          </div>

          {/* Contact + Copyright */}
          <div className="flex flex-col items-end gap-1">
            <a href="tel:+16475753377" className="text-sm text-white/35 transition-colors hover:text-white/75">
              +1 (647) 575-3377
            </a>
            <p className="text-sm text-white/20">
              © 2025 AdRunners. All rights reserved.
            </p>
          </div>
        </div>
      </div>
    </footer>
  )
}
