import type { MetadataRoute } from 'next'

const siteUrl = 'https://adrunners.ca'

const areaSlugs = ['mississauga', 'oakville', 'etobicoke', 'brampton', 'burlington']

export default function sitemap(): MetadataRoute.Sitemap {
  const staticPages: MetadataRoute.Sitemap = [
    {
      url: siteUrl,
      lastModified: new Date(),
      changeFrequency: 'weekly',
      priority: 1,
    },
    {
      url: `${siteUrl}/contact`,
      lastModified: new Date(),
      changeFrequency: 'monthly',
      priority: 0.8,
    },
    {
      url: `${siteUrl}/blog`,
      lastModified: new Date(),
      changeFrequency: 'weekly',
      priority: 0.8,
    },
  ]

  const areaPages: MetadataRoute.Sitemap = areaSlugs.map((slug) => ({
    url: `${siteUrl}/areas/${slug}`,
    lastModified: new Date(),
    changeFrequency: 'monthly' as const,
    priority: 0.7,
  }))

  return [...staticPages, ...areaPages]
}
