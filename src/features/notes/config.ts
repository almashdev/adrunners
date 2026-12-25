// REQ-085: the quiet blog at /notes (kit @almash/kit/blog). AdRunners' part: who writes, what about, which facts, which businesses a post may link.
import type { BlogConfig } from '@almash/kit/blog';
import { ORIGIN } from '@/lib/seo';

export const NOTES_PATH = '/notes';

export const NOTES: BlogConfig = {
  brandSlug: 'adrunners', brandName: 'AdRunners', origin: ORIGIN, basePath: NOTES_PATH, cadenceDays: 3, maxLinks: 2,
  bannedTerms: ['stripe', 'helcim'],
  personas: [
    { id: 'desk', byline: 'AdRunners, from the print desk', voice: 'Plain and a little dry, like someone who has explained the same quote to a hundred small business owners. Concrete examples, no hype.' },
    { id: 'runs', byline: 'The AdRunners distribution team', voice: 'Practical, outdoorsy, a bit blunt. Talks about doorsteps, weather and timing rather than marketing theory.' }
  ],
  targets: [
    { key: 'cleanguys', name: 'CleanGuys', url: 'https://cleanguys.ca/', topics: ['seasonal'], anchors: ['gutters, windows and pressure washing around Toronto', 'a Toronto-area exterior cleaning crew', 'cleanguys.ca'] },
    { key: 'boook', name: 'Boook', url: 'https://boook.ca/', topics: ['seasonal', 'property'], anchors: ['Ontario short-stay properties', 'managing a short-stay property', 'boook.ca'] }
  ],
  topics: [
    { id: 'shared-run', title: 'How a shared door hanger run works', brief: 'What a shared run is and why one advertiser per industry matters.', tags: ['runs'],
      facts: ['AdRunners sells door-hanger and flyer ad slots to local advertisers in the Greater Toronto Area.', 'A run is one distribution through one area, shared by several advertisers.', 'Each shared run has one advertiser per industry.', 'By default there is one run per area per month.', 'Capacity is set per run and per slot type.', 'The rate card depends on the slot type and the area.'] },
    { id: 'request-to-delivery', title: 'From slot request to a delivered run', brief: 'The steps from a slot request to the delivery report.', tags: ['process'],
      facts: ['The steps are: slot request, quote, paid, artwork and proof approved, printed, run delivered with photo and location proof, report.', 'The quote is paid online.', 'Refunds need Admin approval and cancellations follow tiers.', 'The advertiser approves a proof of the artwork before printing.', 'Printing, distribution or both can be booked, as a bundle.', 'A distributor delivers the run and sends photo and location proof.'] },
    { id: 'formats', title: 'Door hanger or flyer', brief: 'The two slot types and how print and distribution fit.', tags: ['formats'],
      facts: ['AdRunners sells door-hanger slots and flyer slots.', 'Printing, distribution, or both together as a bundle can be booked.', 'There are extra runs, late booking and promo codes.', 'Each industry has one advertiser per shared run.'] },
    { id: 'seasonal-timing', title: 'Timing a local campaign around the season', brief: 'Why the month matters and how monthly runs fit a season.', tags: ['seasonal', 'property'],
      facts: ['By default there is one run per area per month.', 'The number of slots on a run is limited.', 'Gutter cleaning is recommended at least twice a year, in late spring and late fall.', 'Clogged gutters can cause leaks, basement flooding and foundation problems.', 'CleanGuys is a Toronto-area crew that books gutters, windows and pressure washing as single jobs.', 'Boook rents properties for short stays in Ontario and also helps owners manage them.'] }
  ]
};
