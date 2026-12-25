import type { Metadata } from 'next'
import Image from 'next/image'
import Link from 'next/link'
import { Newspaper } from 'lucide-react'
import { Page } from '@/features/site/Page'
import { Arrow, btn, btnGhost, card } from '@/features/site/Parts'
import { postDate, BLOG_FEED, cleanPosts } from '@/lib/blog'
import { meta } from '@/lib/page-meta'


export const metadata: Metadata = meta({
  title: 'Door Hanger Marketing Blog',
  description: 'Tips, insights, and updates on door hanger marketing and local advertising strategies for GTA businesses.',
  path: '/blog',
})

interface Post {
  id: string
  title: string
  slug: string
  excerpt: string
  content_html: string
  featured_image_url: string | null
  og_image: string | null
  meta_description: string | null
  published_at: string
  post_url: string
}

async function getPosts(): Promise<Post[]> {
  try {
    const res = await fetch(BLOG_FEED, {
      next: { revalidate: 3600 },
    })
    if (!res.ok) return []
    const data = await res.json()
    return cleanPosts(Array.isArray(data) ? data : (data.posts ?? []))
  } catch {
    return []
  }
}

export default async function BlogPage() {
  const posts = await getPosts()

  return (
    <Page tag="Blog" title="Insights &amp; Updates" trail={[['Home', '/'], ['Blog']]} path="/blog"
      lead="Tips, strategies, and updates on door hanger marketing and local advertising.">
          {posts.length === 0 ? (
            <div className={`${card} sm:p-10`}>
              <p className="font-display text-xl font-bold text-black">No posts yet. Check back soon.</p>
              <p className="mt-2 max-w-2xl text-mid">The advertiser guide walks through a campaign step by step, and the calculator gives you a price in a minute.</p>
              <div className="mt-5 flex flex-wrap gap-3"><Link href="/guide" className={btn}>Read the guide<Arrow /></Link><Link href="/#calculator" className={btnGhost}>Open the calculator</Link></div>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {posts.map((post) => (
                <Link
                  key={post.id}
                  href={`/blog/${post.slug}`}
                  className="group overflow-hidden rounded-2xl border border-border bg-white transition-all duration-200 hover:shadow-lg hover:shadow-black/5 hover:-translate-y-0.5"
                >
                  <article>
                    {/* Thumbnail */}
                    <div className="relative h-48 w-full overflow-hidden bg-gradient-to-br from-brand-light to-cream">
                      {post.featured_image_url ? (
                        <Image
                          src={post.featured_image_url}
                          alt={post.title}
                          fill
                          className="object-cover transition-transform duration-300 group-hover:scale-105"
                          sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
                        />
                      ) : (
                        <div className="flex h-full items-center justify-center">
                          <Newspaper className="h-12 w-12 text-brand-dark/40" strokeWidth={1.5} aria-hidden="true" />
                        </div>
                      )}
                    </div>

                    <div className="p-6">
                      <span className="text-xs font-semibold uppercase tracking-wide text-brand-dark">
                        {postDate(post.published_at, 'MMM d, yyyy')}
                      </span>
                      <h2 className="mt-2 font-display text-lg font-bold leading-snug text-black transition-colors group-hover:text-brand-dark">
                        {post.title}
                      </h2>
                      {post.excerpt && (
                        <p className="mt-2 text-sm leading-relaxed text-mid line-clamp-3">
                          {post.excerpt}
                        </p>
                      )}
                      <span className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-brand-dark">
                        Read More
                        <Arrow />
                      </span>
                    </div>
                  </article>
                </Link>
              ))}
            </div>
          )}
    </Page>
  )
}
