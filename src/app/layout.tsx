import type { Metadata, Viewport } from 'next'
import localFont from 'next/font/local'
import { ORIGIN } from '@/lib/seo'
import './globals.css'
import '@almash/kit/ui/button-motion.css'
import '@almash/kit/select/select.css'
import '@almash/kit/ui/pill.css'
import { ButtonMotion } from '@almash/kit/ui/button-motion'
import { SelectSearch } from '@almash/kit/select'
import { Amounts } from '@almash/kit/forms/amounts'
import { KeepPlace } from '@almash/kit/ui/keep-place'
import { StaleGuard } from '@almash/kit/client-error/StaleGuard'
import { ReportErrors } from '@/lib/client-error/ReportErrors'
import { DomGuard } from '@/lib/client-error/DomGuard'
import { searchVerification } from '@almash/kit/seo'

// Fonts are served from this site (files in src/fonts, SIL Open Font License): no request to another host at build
// time or in the browser.
const plusJakartaSans = localFont({ src: '../fonts/plus-jakarta-sans-latin-wght-normal.woff2', weight: '600 800', variable: '--font-display', display: 'swap' })
const inter = localFont({ src: '../fonts/inter-latin-wght-normal.woff2', weight: '400 600', variable: '--font-sans', display: 'swap' })

export const metadata: Metadata = {
  metadataBase: new URL(ORIGIN), verification: searchVerification(process.env),
  authors: [{ name: 'AdRunners' }],
  manifest: '/manifest.webmanifest',
  icons: { icon: [{ url: '/icon.svg', type: 'image/svg+xml' }, { url: '/icon-32.png', type: 'image/png', sizes: '32x32' }], apple: '/apple-icon.png' },
}
export const viewport: Viewport = { themeColor: '#0d0d0d', width: 'device-width', initialScale: 1, viewportFit: 'cover' }

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en-CA">
      <head><DomGuard /></head>
      <body className={`${plusJakartaSans.variable} ${inter.variable} font-sans antialiased`}><StaleGuard /><ReportErrors /><ButtonMotion /><SelectSearch /><Amounts />{children}<KeepPlace /></body>
    </html>
  )
}
