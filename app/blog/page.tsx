{/* TODO: Replace placeholder cards with MDX posts. See /blog/[slug]/page.tsx for post template. */}

import type { Metadata } from 'next'
import Link from 'next/link'
import { Navbar } from '@/components/Navbar'
import { Footer } from '@/components/Footer'

export const metadata: Metadata = {
  title: 'Blog | AdRunners',
  description: 'Tips, insights, and updates on door hanger marketing and local advertising strategies.',
}

const placeholderPosts = [
  {
    id: 1,
    title: 'Placeholder: The Ultimate Guide to Door Hanger Marketing',
    date: 'Coming Soon',
    excerpt: 'Learn the fundamentals of effective door hanger campaigns and how they can drive local leads for your business.',
  },
  {
    id: 2,
    title: 'Placeholder: Design Tips for High-Converting Door Hangers',
    date: 'Coming Soon',
    excerpt: 'Discover the design principles that make door hangers stand out and drive action from potential customers.',
  },
  {
    id: 3,
    title: 'Placeholder: Case Study: How Local Businesses Win with Print',
    date: 'Coming Soon',
    excerpt: 'Real results from businesses that have used targeted door hanger campaigns to grow their customer base.',
  },
]

export default function BlogPage() {
  return (
    <main>
      <Navbar />
      <section className="bg-cream pt-32 pb-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <span className="text-sm font-medium uppercase tracking-wide text-mid">
            Blog
          </span>
          <h1 className="mt-2 font-display text-4xl font-extrabold text-black sm:text-5xl">
            Insights & Updates
          </h1>
          <div className="mt-4 h-[3px] w-12 bg-orange" />
          <p className="mt-6 max-w-xl text-mid">
            Tips, strategies, and updates on door hanger marketing and local advertising.
          </p>

          {/* Placeholder grid */}
          <div className="mt-12 grid grid-cols-1 gap-8 sm:grid-cols-2 lg:grid-cols-3">
            {placeholderPosts.map((post) => (
              <article
                key={post.id}
                className="overflow-hidden rounded-xl border border-border bg-white"
              >
                {/* Placeholder thumbnail */}
                <div className="h-40 w-full bg-border" />
                <div className="p-6">
                  <span className="text-xs text-mid">{post.date}</span>
                  <h2 className="mt-2 font-display text-lg font-bold text-black">
                    {post.title}
                  </h2>
                  <p className="mt-2 text-sm text-mid">{post.excerpt}</p>
                  <Link
                    href="#"
                    className="mt-4 inline-block text-sm font-semibold text-mid/50 cursor-not-allowed"
                    aria-disabled="true"
                  >
                    Read More →
                  </Link>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>
      <Footer />
    </main>
  )
}
