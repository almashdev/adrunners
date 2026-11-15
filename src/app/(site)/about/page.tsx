import Link from 'next/link'
import { btn, Page } from '@/features/site/Page'
import { meta } from '@/lib/page-meta'

const PATH = '/about'
export const metadata = meta({ title: 'About AdRunners, Door to Door Advertising', path: PATH,
  description: 'AdRunners prints door hangers and flyers and delivers them door to door across the Greater Toronto Area, one business per industry on each shared run.' })

const h2 = 'mt-10 font-display text-2xl font-bold text-black'
const p = 'mt-3 max-w-3xl leading-relaxed text-mid'
export default function AboutPage() {
  return (
    <Page tag="About" title="Advertising that reaches the front door" trail={[['Home', '/'], ['About']]} path={PATH}
      lead="AdRunners prints door hangers and flyers and delivers them by hand, door to door, in neighbourhoods across the Greater Toronto Area.">
      <h2 className={h2}>What we do</h2>
      <p className={p}>Local businesses book a slot on one of our shared runs, or a run of their own. We print the door hangers or flyers, our runners deliver them on the run date, and you get the calls. Book printing, distribution or both as one campaign; booking both takes a bundle discount off.</p>
      <h2 className={h2}>One business per industry</h2>
      <p className={p}>Each shared run takes one business per industry in an area. If a dentist holds a run, no other dentist is on it. The rule is kept by our booking system itself, so a taken slot cannot be sold twice.</p>
      <h2 className={h2}>Prices you can check</h2>
      <p className={p}>Printing is priced per piece by size, colour, sides, paper and quantity, and distribution per door by area and how often you run. The <Link href="/pricing" className="underline">pricing guide</Link> and the calculator use the same rate card we quote from, and a person confirms the final price before anything is booked.</p>
      <h2 className={h2}>Where we deliver</h2>
      <p className={p}>The <Link href="/areas" className="underline">areas page</Link> lists every area we deliver to and the run dates still open. We add areas often.</p>
      <h2 className={h2}>Who we are</h2>
      <p className={p}>AdRunners is part of Almash Corp, a Toronto company. Read <Link href="/how-it-works" className="underline">how a campaign works</Link>, the <Link href="/faq" className="underline">FAQ</Link> and the <Link href="/guide" className="underline">advertiser guide</Link>, or <Link href="/contact" className="underline">contact us</Link>.</p>
      <div className="mt-10"><Link href="/request" className={btn}>Request a slot on a run</Link></div>
    </Page>
  )
}
