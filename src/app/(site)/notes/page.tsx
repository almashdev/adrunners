import '@almash/kit/blog/blog.css'
import Link from 'next/link'
import { BlogIndex, indexMeta } from '@almash/kit/blog/pages'
import { NOTES } from '@/features/notes/config'
import { Footer } from '@/features/site/Footer'
import { Navbar } from '@/features/site/Navbar'
import { Page } from '@/features/site/Page'
import { Arrow, btn, btnGhost, card } from '@/features/site/Parts'
import { seo } from '@/lib/seo'
import { publishedNotes } from '@/server/notes'

// REQ-085: the quiet blog. No menu item; one small footer link; its posts are in the sitemap.
export const generateMetadata = () => indexMeta(seo, NOTES)
export default async function Notes() {
  const posts = await publishedNotes()
  if (posts.length === 0) return (
    <Page tag="Notes" title="Notes from AdRunners" trail={[['Home', '/'], ['Notes']]} path="/notes" lead="Short pieces from the print desk and the people who walk the routes.">
      <div className={`${card} sm:p-10`}>
        <p className="font-display text-xl font-bold text-black">The first note is on its way.</p>
        <p className="mt-2 max-w-2xl text-mid">The advertiser guide walks through a campaign step by step, and every open run date is on the areas page.</p>
        <div className="mt-5 flex flex-wrap gap-3"><Link href="/guide" className={btn}>Read the guide<Arrow /></Link><Link href="/areas" className={btnGhost}>See open runs</Link></div>
      </div>
    </Page>
  )
  return <main><Navbar /><div className="pt-24"><BlogIndex cfg={NOTES} posts={posts} seo={seo} /></div><Footer /></main>
}
