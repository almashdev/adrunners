import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import fs from 'fs'
import path from 'path'
import { Navbar } from '@/components/Navbar'
import { Footer } from '@/components/Footer'

// This is a placeholder for MDX blog post support
// When you add @next/mdx and MDX files, update this to read from /content/blog/

interface BlogPost {
  slug: string
  title: string
  date: string
  content: string
}

// Placeholder function - replace with MDX reading logic
async function getPost(slug: string): Promise<BlogPost | null> {
  const contentDir = path.join(process.cwd(), 'content', 'blog')
  
  try {
    const filePath = path.join(contentDir, `${slug}.mdx`)
    
    if (!fs.existsSync(filePath)) {
      return null
    }
    
    const fileContent = fs.readFileSync(filePath, 'utf-8')
    
    // Basic frontmatter parsing (placeholder)
    const frontmatterMatch = fileContent.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/)
    
    if (!frontmatterMatch) {
      return null
    }
    
    const frontmatter = frontmatterMatch[1]
    const content = frontmatterMatch[2]
    
    const titleMatch = frontmatter.match(/title:\s*['"]?(.+?)['"]?\s*$/m)
    const dateMatch = frontmatter.match(/date:\s*['"]?(.+?)['"]?\s*$/m)
    
    return {
      slug,
      title: titleMatch?.[1] || 'Untitled',
      date: dateMatch?.[1] || 'Unknown date',
      content,
    }
  } catch {
    return null
  }
}

async function getAllSlugs(): Promise<string[]> {
  const contentDir = path.join(process.cwd(), 'content', 'blog')
  
  try {
    if (!fs.existsSync(contentDir)) {
      return []
    }
    
    const files = fs.readdirSync(contentDir)
    return files
      .filter((file) => file.endsWith('.mdx'))
      .map((file) => file.replace('.mdx', ''))
  } catch {
    return []
  }
}

export async function generateStaticParams() {
  const slugs = await getAllSlugs()
  return slugs.map((slug) => ({ slug }))
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>
}): Promise<Metadata> {
  const { slug } = await params
  const post = await getPost(slug)
  
  if (!post) {
    return {
      title: 'Post Not Found | AdRunners Blog',
    }
  }

  return {
    title: `${post.title} | AdRunners Blog`,
    description: `Read ${post.title} on the AdRunners blog.`,
  }
}

export default async function BlogPostPage({
  params,
}: {
  params: Promise<{ slug: string }>
}) {
  const { slug } = await params
  const post = await getPost(slug)

  if (!post) {
    notFound()
  }

  return (
    <main>
      <Navbar />
      <article className="bg-white pt-32 pb-20">
        <div className="mx-auto max-w-2xl px-4 sm:px-6 lg:px-8">
          <Link
            href="/blog"
            className="inline-flex items-center gap-2 text-sm text-mid hover:text-black"
          >
            ← Back to Blog
          </Link>
          
          <header className="mt-8">
            <span className="text-sm text-mid">{post.date}</span>
            <h1 className="mt-2 font-display text-3xl font-extrabold text-black sm:text-4xl">
              {post.title}
            </h1>
          </header>

          <div className="prose prose-neutral mt-10 max-w-none">
            {/* When MDX is configured, render the actual content here */}
            <p className="text-mid">
              {post.content || 'Content will appear here when MDX is configured.'}
            </p>
          </div>
        </div>
      </article>
      <Footer />
    </main>
  )
}
