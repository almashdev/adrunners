import { breadcrumbs, graph, jsonLdScript, organization, website, type Node, type Trail } from '@almash/kit/seo'
import { seo, SITE_DESCRIPTION } from '@/lib/seo'
import { phoneDigits, setting, type SiteData } from '@/lib/site-types'

// Structured data for every public page: the business, the website, and the breadcrumb trail on inner pages.
// Ratings are only on /reviews, and only from real published reviews (0214).
export function SiteJsonLd({ site }: { site: SiteData }) {
  const business: Node = {
    '@type': 'LocalBusiness', '@id': `${seo.origin}/#business`, name: 'AdRunners', description: SITE_DESCRIPTION, url: seo.origin,
    email: setting(site, 'support_email') || undefined, ...(phoneDigits(site) ? { telephone: phoneDigits(site) } : {}),
    areaServed: [...site.areas.map((a) => a.name), 'Greater Toronto Area'],
    serviceType: ['Door Hanger Printing', 'Door Hanger Distribution', 'Flyer Printing', 'Flyer Distribution'],
  }
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript(graph([organization(seo, { description: SITE_DESCRIPTION, email: setting(site, 'support_email') || undefined }), website(seo), business])) }} />
}

export function PageJsonLd({ trail, path, nodes = [] }: { trail: Trail; path: string; nodes?: Array<Node | null> }) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript(graph([breadcrumbs(seo, trail, path), ...nodes])) }} />
}
