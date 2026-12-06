import '@almash/kit/blog/blog.css'
import { notFound } from 'next/navigation'
import { BlogPostView, postMeta } from '@almash/kit/blog/pages'
import { NOTES } from '@/features/notes/config'
import { Footer } from '@/features/site/Footer'
import { Navbar } from '@/features/site/Navbar'
import { seo } from '@/lib/seo'
import { publishedNote } from '@/server/notes'

interface Props { params: Promise<{ slug: string }> }
export async function generateMetadata({ params }: Props) {
  const p = await publishedNote((await params).slug)
  return p ? postMeta(seo, NOTES, p) : { title: 'Not found', robots: { index: false } }
}
export default async function Note({ params }: Props) {
  const p = await publishedNote((await params).slug)
  if (!p) notFound()
  return <main><Navbar /><div className="pt-24"><BlogPostView seo={seo} cfg={NOTES} post={p} /></div><Footer /></main>
}
