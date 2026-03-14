'use client'

import { useEffect, useState } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { Menu, X } from 'lucide-react'
import { useScrollProgress } from '@/hooks/useScrollProgress'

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
            <Link href="/" className="flex items-center gap-2.5 group">
              {/*
                LOGO: Once you extract the logo from the ZIP, place the full logo file in /public/
                and replace the contents of this <Link> with:
                <Image src="/logo.svg" alt="AdRunners" width={160} height={44} priority />
              */}
              <div className="relative h-8 w-8 shrink-0 overflow-hidden rounded-md transition-transform duration-200 group-hover:scale-105">
                <Image
                  src="/icon.svg"
                  alt="AdRunners icon"
                  width={32}
                  height={32}
                  priority
                  className="h-full w-full object-contain"
                />
              </div>
              <span className="font-display text-[1.2rem] font-[800] leading-none tracking-tight">
                <span className="text-black">Ad</span>
                <span className="text-orange">Runners</span>
              </span>
            </Link>

            {/* Desktop Navigation */}
            <div className="hidden items-center gap-7 md:flex">
              {navLinks.map((link) => (
                <Link
                  key={link.href}
                  href={link.href}
                  className="relative text-sm font-medium text-black/65 transition-colors hover:text-black
                    after:absolute after:-bottom-0.5 after:left-0 after:h-[2px] after:w-0 after:bg-orange
                    after:transition-all after:duration-200 hover:after:w-full"
                >
                  {link.label}
                </Link>
              ))}
              <Link
                href="/contact"
                className="btn-shimmer rounded-lg bg-orange px-5 py-2.5 text-sm font-semibold text-white
                  transition-all duration-200 hover:bg-orange-dark hover:shadow-lg hover:shadow-orange/20
                  hover:-translate-y-px active:translate-y-0"
              >
                Start a Campaign
              </Link>
            </div>

            {/* Mobile Menu Button */}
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
            <Link href="/" className="flex items-center gap-2" onClick={() => setMobileOpen(false)}>
              <Image src="/icon.svg" alt="AdRunners" width={28} height={28} />
              <span className="font-display text-lg font-[800]">
                <span className="text-black">Ad</span>
                <span className="text-orange">Runners</span>
              </span>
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
                  transition-colors hover:bg-cream hover:text-orange"
              >
                {link.label}
              </Link>
            ))}
            <Link
              href="/contact"
              onClick={() => setMobileOpen(false)}
              className="btn-shimmer mt-6 rounded-lg bg-orange px-5 py-3.5 text-center text-sm
                font-semibold text-white transition-all hover:bg-orange-dark"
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
