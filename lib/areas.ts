export interface Area {
  slug: string
  name: string
  icon: string
  headline: string
  intro: string
  metaTitle: string
  metaDescription: string
}

export const areas: Area[] = [
  {
    slug: 'mississauga',
    name: 'Mississauga',
    icon: '🏙️',
    headline: 'Door Hanger Campaigns in Mississauga',
    intro:
      'Reach households across Mississauga with targeted door hanger campaigns. From Port Credit to Meadowvale, we cover the neighbourhoods where your customers live.',
    metaTitle: 'Door Hanger Marketing in Mississauga | AdRunners',
    metaDescription:
      'Targeted door hanger printing and distribution in Mississauga. Reach local households with a done-for-you campaign from AdRunners.',
  },
  {
    slug: 'oakville',
    name: 'Oakville',
    icon: '🏡',
    headline: 'Door Hanger Campaigns in Oakville',
    intro:
      'Connect with Oakville homeowners through premium door hanger distribution. We target the affluent neighbourhoods that matter most to your business.',
    metaTitle: 'Door Hanger Marketing in Oakville | AdRunners',
    metaDescription:
      'Targeted door hanger printing and distribution in Oakville. Reach local households with a done-for-you campaign from AdRunners.',
  },
  {
    slug: 'etobicoke',
    name: 'Etobicoke',
    icon: '🌆',
    headline: 'Door Hanger Campaigns in Etobicoke',
    intro:
      'Expand your reach across Etobicoke with strategic door hanger distribution. From the Kingsway to Long Branch, we hit the streets that drive results.',
    metaTitle: 'Door Hanger Marketing in Etobicoke | AdRunners',
    metaDescription:
      'Targeted door hanger printing and distribution in Etobicoke. Reach local households with a done-for-you campaign from AdRunners.',
  },
  {
    slug: 'brampton',
    name: 'Brampton',
    icon: '🏘️',
    headline: 'Door Hanger Campaigns in Brampton',
    intro:
      'Tap into Brampton\'s growing communities with targeted door hanger campaigns. We reach the families and homeowners that keep your business thriving.',
    metaTitle: 'Door Hanger Marketing in Brampton | AdRunners',
    metaDescription:
      'Targeted door hanger printing and distribution in Brampton. Reach local households with a done-for-you campaign from AdRunners.',
  },
  {
    slug: 'burlington',
    name: 'Burlington',
    icon: '🏞️',
    headline: 'Door Hanger Campaigns in Burlington',
    intro:
      'Reach Burlington residents with high-quality door hanger distribution. From downtown to Aldershot, we put your message directly in hand.',
    metaTitle: 'Door Hanger Marketing in Burlington | AdRunners',
    metaDescription:
      'Targeted door hanger printing and distribution in Burlington. Reach local households with a done-for-you campaign from AdRunners.',
  },
]

export function getAreaBySlug(slug: string): Area | undefined {
  return areas.find((area) => area.slug === slug)
}
