import type { Metadata } from 'next'
import Image from 'next/image'
import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import { notFound } from 'next/navigation'
import { Navbar } from '@/features/site/Navbar'
import { Footer } from '@/features/site/Footer'
import { postDate, BLOG_FEED, httpsOnly } from '@/lib/blog'
import { sanitizeHtml } from '@/lib/sanitize-html'
import { meta } from '@/lib/page-meta'
import { PageJsonLd } from '@/features/site/JsonLd'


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

async function getPost(slug: string): Promise<Post | null> {
  try {
    if (!/^[a-z0-9][a-z0-9-]{0,119}$/.test(slug)) return null
    const res = await fetch(`${BLOG_FEED}&slug=${encodeURIComponent(slug)}`, {
      next: { revalidate: 3600 },
    })
    if (!res.ok) return null
    const data = await res.json()
    // API may return the post directly or wrapped
    const post = Array.isArray(data) ? data[0] : (data.post ?? data)
    if (!post?.slug || typeof post.title !== 'string') return null
    return { ...post, featured_image_url: httpsOnly(post.featured_image_url), og_image: httpsOnly(post.og_image) }
  } catch {
    return null
  }
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>
}): Promise<Metadata> {
  const { slug } = await params
  const post = await getPost(slug)

  if (!post) return { title: 'Post Not Found | AdRunners Blog', robots: { index: false, follow: true } }
  const description = String(post.meta_description ?? post.excerpt ?? '').slice(0, 160)
  return meta({ title: `${String(post.title).slice(0, 42)} | AdRunners Blog`, rawTitle: true, description, path: `/blog/${post.slug}`, type: 'article',
    image: post.og_image ?? undefined, published: post.published_at })
}

export default async function BlogPostPage({
  params,
}: {
  params: Promise<{ slug: string }>
}) {
  const { slug } = await params
  const post = await getPost(slug)

  if (!post) notFound()

  return (
    <main>
      <Navbar />
      <PageJsonLd trail={[['Home', '/'], ['Blog', '/blog'], [post.title]]} path={`/blog/${post.slug}`} />
      <article className="bg-white pt-24 pb-16">
        <div className="mx-auto max-w-3xl px-4 sm:px-6 lg:px-8">
          {/* Back link */}
          <Link
            href="/blog"
            className="inline-flex min-h-[44px] items-center gap-2 text-sm font-medium text-mid transition-colors hover:text-black"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Back to Blog
          </Link>

          {/* Header */}
          <header className="mt-8">
            <span className="text-xs font-semibold uppercase tracking-wide text-brand-dark">
              {postDate(post.published_at, 'MMMM d, yyyy')}
            </span>
            <h1 className="mt-3 font-display text-3xl font-extrabold leading-tight tracking-tight text-black sm:text-4xl">
              {post.title}
            </h1>
            {post.excerpt && (
              <p className="mt-4 text-lg leading-relaxed text-mid">
                {post.excerpt}
              </p>
            )}
          </header>

          {/* Featured image */}
          {post.featured_image_url && (
            <div className="relative mt-8 h-64 w-full overflow-hidden rounded-2xl sm:h-80">
              <Image
                src={post.featured_image_url}
                alt={post.title}
                fill
                className="object-cover"
                priority
                sizes="(max-width: 768px) 100vw, 672px"
              />
            </div>
          )}

          {/* Body */}
          <div
            className="prose mt-10"
            dangerouslySetInnerHTML={{ __html: sanitizeHtml(post.content_html) }}
          />

          {/* Footer nav */}
          <div className="mt-16 border-t border-border pt-8">
            <Link
              href="/blog"
              className="inline-flex min-h-[44px] items-center gap-2 text-sm font-semibold text-brand-dark transition-colors hover:text-brand-deep"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" /> All Posts
            </Link>
          </div>
        </div>
      </article>
      <Footer />
    </main>
  )
}
