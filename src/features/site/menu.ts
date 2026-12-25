// REQ-083: the public menu, built by the kit's SiteMenu.
import type { MenuItem } from '@almash/kit/site-menu';

export const MENU: MenuItem[] = [
  { label: 'Advertise', href: '/advertise', allLabel: 'Advertise with us', children: [
    { label: 'Door hanger and flyer delivery', href: '/distribution' }, { label: 'Printing, delivery or both', href: '/services' }, { label: 'Campaigns', href: '/campaign' },
    { label: 'Pricing', href: '/pricing' }, { label: 'Bundles', href: '/bundles' }, { label: 'Design your hanger', href: '/design' }, { label: 'Request a campaign', href: '/request' },
  ] },
  { label: 'How it works', href: '/how-it-works' },
  { label: 'Areas', href: '/areas' },
  { label: 'Resources', href: '/guide', allLabel: 'Advertiser guide', children: [
    { label: 'Guide', href: '/guide' }, { label: 'Blog', href: '/blog' }, { label: 'Compare', href: '/compare' }, { label: 'FAQ', href: '/faq' },
  ] },
  { label: 'About', href: '/about', allLabel: 'About AdRunners', children: [
    { label: 'Hand out flyers with us', href: '/deliver' }, { label: 'Careers', href: '/careers' }, { label: 'Refer an advertiser', href: '/partners' },
  ] },
  { label: 'Contact', href: '/contact' },
];
