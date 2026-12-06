'use client'

import { useEffect, useState } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Menu, X } from 'lucide-react'
import { SiteSearch } from '@almash/kit/search/widget'
import { GROUPS } from '@/features/search/items'
import { useScrollProgress } from '@/features/site/hooks/useScrollProgress'

const navLinks = [
  { href: '/#how-it-works', label: 'How It Works' },
  { href: '/#why-adrunners', label: 'Why AdRunners' },
  { href: '/#areas', label: 'Areas' },
  { href: '/#calculator', label: 'Get a Quote' },
  { href: '/contact', label: 'Contact' },
]

export function Navbar() {
  const [scrolled, setScrolled] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)
  const progress = useScrollProgress()
  const router = useRouter()

  useEffect(() => {
    const handleScroll = () => setScrolled(window.scrollY > 20)
    window.addEventListener('scroll', handleScroll, { passive: true })
    return () => window.removeEventListener('scroll', handleScroll)
  }, [])

  useEffect(() => {
    document.body.style.overflow = mobileOpen ? 'hidden' : ''
    return () => { document.body.style.overflow = '' }
  }, [mobileOpen])

  return (
    <>
      {/* Scroll progress bar */}
      <div
        className="scroll-progress-bar"
        style={{ width: `${progress * 100}%` }}
        aria-hidden="true"
      />

      <nav
        className={`fixed top-0 left-0 right-0 z-50 transition-all duration-300 ${
          scrolled
            ? 'bg-white/92 backdrop-blur-md shadow-sm border-b border-border/60'
            : 'bg-white/90 backdrop-blur-md'
        }`}
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex h-16 items-center justify-between">

            {/* LOGO */}
            <Link href="/" className="flex items-center group"><span className="sr-only">AdRunners home</span>
              <Image
                src="/logo.svg"
                alt="AdRunners"
                width={180}
                height={44}
                priority
                className="h-9 w-auto object-contain transition-opacity duration-200 group-hover:opacity-85"
              />
            </Link>

            {/* Desktop Navigation */}
            <div className="hidden items-center gap-7 md:flex">
              {navLinks.map((link) => (
                <Link
                  key={link.href}
                  href={link.href}
                  className="relative text-sm font-medium text-black/65 transition-colors hover:text-black
                    after:absolute after:-bottom-0.5 after:left-0 after:h-[2px] after:w-0 after:bg-brand
                    after:transition-all after:duration-200 hover:after:w-full"
                >
                  {link.label}
                </Link>
              ))}
              <Link
                href="/contact"
                className="btn btn--primary btn--sm btn-shimmer rounded-xl bg-brand-dark px-5 py-2.5 text-sm font-semibold text-white
                  transition-all duration-200 hover:bg-brand-deep hover:shadow-lg hover:shadow-brand/20
                  hover:-translate-y-px active:translate-y-0"
              >
                Start a Campaign
              </Link>
            </div>

            {/* Mobile Menu Button */}
            <span className="flex items-center gap-1"><SiteSearch brand="adrunners" groups={GROUPS} order={['pages', 'areas', 'portals']} navigate={router.push} placeholder="A page, an area, a price" /></span>
            <button
              onClick={() => setMobileOpen(true)}
              className="flex h-10 w-10 items-center justify-center rounded-lg text-black transition-colors hover:bg-cream md:hidden"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>
          </div>
        </div>
      </nav>

      {/* Mobile Drawer */}
      <div
        className={`fixed inset-0 z-50 md:hidden transition-all duration-300 ${
          mobileOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
        }`}
      >
        <div
          className={`absolute inset-0 bg-black/60 backdrop-blur-sm transition-opacity duration-300 ${
            mobileOpen ? 'opacity-100' : 'opacity-0'
          }`}
          onClick={() => setMobileOpen(false)}
        />

        <div
          className={`absolute right-0 top-0 bottom-0 w-full max-w-sm bg-white p-6 shadow-2xl
            transition-transform duration-300 ease-out ${
            mobileOpen ? 'translate-x-0' : 'translate-x-full'
          }`}
        >
          <div className="flex items-center justify-between">
            <Link href="/" className="flex items-center" onClick={() => setMobileOpen(false)}><span className="sr-only">AdRunners home</span>
              <Image src="/logo.svg" alt="AdRunners" width={150} height={36} className="h-8 w-auto object-contain" />
            </Link>
            <button
              onClick={() => setMobileOpen(false)}
              className="flex h-10 w-10 items-center justify-center rounded-lg bg-cream transition-colors hover:bg-border"
              aria-label="Close menu"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <div className="mt-10 flex flex-col gap-1">
            {navLinks.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                onClick={() => setMobileOpen(false)}
                className="rounded-lg px-4 py-3 font-display text-base font-semibold text-black
                  transition-colors hover:bg-cream hover:text-brand-dark"
              >
                {link.label}
              </Link>
            ))}
            <Link
              href="/contact"
              onClick={() => setMobileOpen(false)}
              className="btn btn--primary btn-shimmer mt-6 rounded-xl bg-brand-dark px-5 py-3.5 text-center text-sm
                font-semibold text-white transition-all hover:bg-brand-deep"
            >
              Start a Campaign
            </Link>
          </div>

          <p className="absolute bottom-8 left-6 text-xs text-mid">
            adrunners.ca · GTA Door Hangers
          </p>
        </div>
      </div>
    </>
  )
}
