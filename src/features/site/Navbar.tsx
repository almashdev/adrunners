'use client'

import { useEffect, useState, type CSSProperties } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Menu, X } from 'lucide-react'
import { SiteMenu } from '@almash/kit/site-menu'
import { MENU } from '@/features/site/menu'
import { SiteSearch } from '@almash/kit/search/widget'
import { GROUPS } from '@/features/search/items'
import { useSite } from './SiteContext'
import { bareAddress, ownAddress } from '@/lib/site-types'

const menuVars = { "--sm-fg": "rgba(0,0,0,.7)", "--sm-hover": "#000", "--sm-panel-bg": "#fff", "--sm-panel-fg": "#000", "--sm-border": "rgba(0,0,0,.12)", "--sm-gap": "clamp(.9rem, 1.6vw, 1.5rem)", "--sm-size": ".875rem" } as CSSProperties

export function Navbar() {
  const [scrolled, setScrolled] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)
  const router = useRouter()
  const { site } = useSite(), own = ownAddress(site)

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
      <div className="scroll-progress-bar" aria-hidden="true" />

      <nav
        className={`fixed top-0 left-0 right-0 z-50 transition-all duration-300 ${
          scrolled
            ? 'bg-white/95 backdrop-blur-md shadow-sm'
            : 'bg-white/90 backdrop-blur-md'
        }`}
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex h-16 items-center justify-between">

            {/* LOGO */}
            <Link href="/" className="flex min-w-0 shrink items-center group"><span className="sr-only">AdRunners home</span>
              <Image
                src="/logo.svg"
                alt="AdRunners"
                width={180}
                height={44}
                priority
                className="h-8 w-auto min-w-0 min-[360px]:h-9 max-w-full object-contain object-left transition-opacity duration-200 group-hover:opacity-85"
              />
            </Link>

            {/* Desktop Navigation */}
            <div className="hidden shrink-0 items-center gap-5 pl-6 lg:flex xl:gap-7">
              <div style={menuVars}><SiteMenu items={MENU} /></div>
              <Link
                href="/request"
                className="btn btn--primary btn--sm btn-shimmer whitespace-nowrap rounded-xl bg-brand-dark px-4 py-2.5 text-sm xl:px-5 font-semibold text-white
                  transition-all duration-200 hover:bg-brand-deep hover:shadow-lg hover:shadow-brand/20
                  hover:-translate-y-px active:translate-y-0"
              >
                Request a Slot
              </Link>
            </div>

            {/* Mobile Menu Button */}
            <span className="flex shrink-0 items-center gap-1"><SiteSearch brand="adrunners" groups={GROUPS} mineUrl="/api/search/mine" order={['pages', 'areas', 'portals']} navigate={router.push} placeholder="A page, an area, a price" /></span>
            <button
              onClick={() => setMobileOpen(true)}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-black transition-colors hover:bg-cream lg:hidden"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>
          </div>
        </div>
      </nav>

      {/* Mobile Drawer */}
      <div inert={!mobileOpen}
        className={`fixed inset-0 z-50 lg:hidden transition-all duration-300 ${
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
          className={`absolute right-0 top-0 bottom-0 w-full max-w-sm overflow-y-auto bg-white p-6 pr-[max(1.5rem,env(safe-area-inset-right))] shadow-2xl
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
              className="flex h-11 w-11 items-center justify-center rounded-lg bg-cream transition-colors hover:bg-border"
              aria-label="Close menu"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <div className="mt-10 flex flex-col gap-1">
            <div style={menuVars}><SiteMenu items={MENU} variant="stack" onNavigate={() => setMobileOpen(false)} /></div>
            <Link
              href="/request"
              onClick={() => setMobileOpen(false)}
              className="btn btn--primary btn-shimmer mt-6 rounded-xl bg-brand-dark px-5 py-3.5 text-center text-sm
                font-semibold text-white transition-all hover:bg-brand-deep"
            >
              Request a Slot
            </Link>
          </div>

          <p className="mt-6 text-xs text-mid">
            {own ? `${bareAddress(own)} · ` : ''}GTA Door Hangers
          </p>
        </div>
      </div>
    </>
  )
}
