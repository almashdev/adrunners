import type { Metadata, Viewport } from 'next'
import { Plus_Jakarta_Sans, Inter } from 'next/font/google'
import { Analytics } from '@vercel/analytics/next'
import { SpeedInsights } from '@vercel/speed-insights/next'
import './globals.css'

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['600', '700', '800'],
  variable: '--font-display',
  display: 'swap',
})

const inter = Inter({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-sans',
  display: 'swap',
})

const siteUrl = 'https://adrunners.ca'
const siteTitle = 'AdRunners | Door Hanger Printing & Distribution in the GTA'
const siteDescription =
  'High-quality door hanger printing and reliable neighbourhood distribution in the Greater Toronto Area. We put your business in front of real households — guaranteed.'

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: siteTitle,
  description: siteDescription,
  keywords: [
    'door hanger advertising',
    'door hanger distribution GTA',
    'flyer delivery Toronto',
    'neighbourhood marketing',
    'direct mail alternative',
    'Mississauga flyer distribution',
    'Oakville door hangers',
    'local business advertising Toronto',
  ],
  authors: [{ name: 'AdRunners' }],
  openGraph: {
    type: 'website',
    url: siteUrl,
    title: siteTitle,
    description: siteDescription,
    siteName: 'AdRunners',
    locale: 'en_CA',
  },
  twitter: {
    card: 'summary_large_image',
    title: siteTitle,
    description: siteDescription,
  },
  robots: {
    index: true,
    follow: true,
  },
  alternates: {
    canonical: siteUrl,
  },
  icons: {
    icon: [
      {
        url: '/icon-light-32x32.png',
        media: '(prefers-color-scheme: light)',
      },
      {
        url: '/icon-dark-32x32.png',
        media: '(prefers-color-scheme: dark)',
      },
      {
        url: '/icon.svg',
        type: 'image/svg+xml',
      },
    ],
    apple: '/apple-icon.png',
  },
}

export const viewport: Viewport = {
  themeColor: '#0d0d0d',
  width: 'device-width',
  initialScale: 1,
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="en-CA">
      <body className={`${plusJakartaSans.variable} ${inter.variable} font-sans antialiased`}>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              '@context': 'https://schema.org',
              '@type': 'LocalBusiness',
              name: 'AdRunners',
              description: siteDescription,
              url: siteUrl,
              email: 'hello@adrunners.ca',
              areaServed: [
                'Mississauga', 'Oakville', 'Etobicoke', 'Brampton', 'Burlington',
                'Greater Toronto Area',
              ],
              serviceType: [
                'Door Hanger Printing',
                'Door Hanger Distribution',
                'Flyer Distribution',
                'Direct Mail Marketing',
              ],
              sameAs: [siteUrl],
            }),
          }}
        />
        {children}
        <Analytics />
        <SpeedInsights />
      </body>
    </html>
  )
}
