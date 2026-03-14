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
    title: 'The Ultimate Guide to Door Hanger Marketing',
    date: 'Coming Soon',
    excerpt: 'Learn the fundamentals of effective door hanger campaigns and how they can drive local leads for your business.',
    accent: 'from-blue-100 to-blue-50',
  },
  {
    id: 2,
    title: 'Design Tips for High-Converting Door Hangers',
    date: 'Coming Soon',
    excerpt: 'Discover the design principles that make door hangers stand out and drive action from potential customers.',
    accent: 'from-orange-light to-cream',
  },
  {
    id: 3,
    title: 'How Local Businesses Win With Print Advertising',
    date: 'Coming Soon',
    excerpt: 'Real results from businesses that have used targeted door hanger campaigns to grow their customer base.',
    accent: 'from-cream to-white',
  },
]

export default function BlogPage() {
  return (
    <main>
      <Navbar />
      <section className="bg-cream pt-32 pb-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <span className="section-tag">Blog</span>
          <h1 className="mt-3 font-display text-4xl font-extrabold tracking-tight text-black sm:text-5xl">
            Insights & Updates
          </h1>
          <div className="mt-4 h-[3px] w-12 rounded-full bg-orange" />
          <p className="mt-5 max-w-xl text-mid">
            Tips, strategies, and updates on door hanger marketing and local advertising. Posts coming soon.
          </p>

          {/* Placeholder grid */}
          <div className="mt-12 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {placeholderPosts.map((post) => (
              <article
                key={post.id}
                className="overflow-hidden rounded-2xl border border-border bg-white transition-shadow hover:shadow-md"
              >
                {/* Placeholder thumbnail — gradient instead of flat grey */}
                <div className={`h-44 w-full bg-gradient-to-br ${post.accent} flex items-center justify-center`}>
                  <span className="text-4xl opacity-20">📰</span>
                </div>
                <div className="p-6">
                  <span className="text-xs font-semibold uppercase tracking-wide text-orange">
                    {post.date}
                  </span>
                  <h2 className="mt-2 font-display text-lg font-bold leading-snug text-black">
                    {post.title}
                  </h2>
                  <p className="mt-2 text-sm leading-relaxed text-mid">{post.excerpt}</p>
                  <span
                    className="mt-4 inline-block text-sm font-semibold text-mid/40 cursor-not-allowed select-none"
                    aria-disabled="true"
                    title="Coming soon"
                  >
                    Read More →
                  </span>
                </div>
              </article>
            ))}
          </div>

          <p className="mt-10 text-sm text-mid">
            Want to be notified when we publish?{' '}
            <Link href="/contact" className="font-semibold text-orange underline underline-offset-2 hover:text-orange-dark">
              Get in touch →
            </Link>
          </p>
        </div>
      </section>
      <Footer />
    </main>
  )
}
