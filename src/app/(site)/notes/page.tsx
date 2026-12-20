import '@almash/kit/blog/blog.css'
import { BlogIndex, indexMeta } from '@almash/kit/blog/pages'
import { NOTES } from '@/features/notes/config'
import { Footer } from '@/features/site/Footer'
import { Navbar } from '@/features/site/Navbar'
import { seo } from '@/lib/seo'
import { publishedNotes } from '@/server/notes'

// REQ-085: the quiet blog. No menu item; one small footer link; its posts are in the sitemap.
export const generateMetadata = () => indexMeta(seo, NOTES)
export default async function Notes() {
  return <main><Navbar /><div className="pt-24"><BlogIndex cfg={NOTES} posts={await publishedNotes()} seo={seo} /></div><Footer /></main>
}
