import type { Metadata } from 'next'
import Image from 'next/image'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Navbar } from '@/features/site/Navbar'
import { Footer } from '@/features/site/Footer'
import { format } from 'date-fns'

export const revalidate = 3600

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
    const res = await fetch(`https://almash.ca/api/blogs?source=adrunners&slug=${slug}`, {
      next: { revalidate: 3600 },
    })
    if (!res.ok) return null
    const data = await res.json()
    // API may return the post directly or wrapped
    const post = Array.isArray(data) ? data[0] : (data.post ?? data)
    return post?.slug ? post : null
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

  if (!post) return { title: 'Post Not Found | AdRunners Blog' }

  return {
    title: `${post.title} | AdRunners Blog`,
    description: post.meta_description ?? post.excerpt ?? undefined,
    alternates: {
      canonical: `https://adrunners.ca/blog/${post.slug}`,
    },
    openGraph: {
      title: post.title,
      description: post.meta_description ?? post.excerpt ?? undefined,
      ...(post.og_image && { images: [{ url: post.og_image }] }),
    },
    twitter: {
      card: post.og_image ? 'summary_large_image' : 'summary',
      title: post.title,
      description: post.meta_description ?? post.excerpt ?? undefined,
      ...(post.og_image && { images: [post.og_image] }),
    },
  }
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
      <article className="bg-white pt-32 pb-20">
        <div className="mx-auto max-w-2xl px-4 sm:px-6 lg:px-8">
          {/* Back link */}
          <Link
            href="/blog"
            className="inline-flex items-center gap-2 text-sm font-medium text-mid transition-colors hover:text-black"
          >
            <span aria-hidden="true">←</span> Back to Blog
          </Link>

          {/* Header */}
          <header className="mt-8">
            <span className="text-xs font-semibold uppercase tracking-wide text-orange">
              {format(new Date(post.published_at), 'MMMM d, yyyy')}
            </span>
            <h1 className="mt-3 font-display text-3xl font-extrabold leading-tight tracking-tight text-black sm:text-4xl">
              {post.title}
            </h1>
            {post.excerpt && (
              <p className="mt-4 text-lg leading-relaxed text-mid">
                {post.excerpt}
              </p>
            )}
            <div className="mt-6 h-[3px] w-12 rounded-full bg-orange" />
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
            dangerouslySetInnerHTML={{ __html: post.content_html }}
          />

          {/* Footer nav */}
          <div className="mt-16 border-t border-border pt-8">
            <Link
              href="/blog"
              className="inline-flex items-center gap-2 text-sm font-semibold text-orange transition-colors hover:text-orange-dark"
            >
              <span aria-hidden="true">←</span> All Posts
            </Link>
          </div>
        </div>
      </article>
      <Footer />
    </main>
  )
}
