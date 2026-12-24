// The designs a person starts from, and the one reader of a design sent to the server. Pure code, shared by the site, the
// server and the phone app. Start words are plain prompts to replace, never a claim about anyone's business.
import { HEAD_FACES, isColour, LIMITS, SIZES, SLOTS, STYLES, type Design, type StyleId } from './engine.ts';

export interface Template { id: string; label: string; style: StyleId; face: Design['face']; main: string; accent: string; headline: string; points: string[] }
const t = (id: string, label: string, style: StyleId, face: Design['face'], main: string, accent: string, headline: string, points: string[]): Template => ({ id, label, style, face, main, accent, headline, points });

/** One start per industry on the request form (the same ids), so the industry picked there opens its own layout. */
export const TEMPLATES: readonly Template[] = [
  t('restaurant', 'Restaurant', 'diagonal', 'poster', '#A3211F', '#FFC93C', 'Dinner is around the corner', ['Dine in or take out', 'Order by phone or online']),
  t('landscaping', 'Landscaping', 'band', 'modern', '#1F6B3A', '#F6D34B', 'A lawn you will love coming home to', ['Mowing and trimming', 'Spring and fall clean-ups', 'Garden beds and mulch']),
  t('roofing', 'Roofing', 'diagonal', 'modern', '#26323F', '#F28C28', 'Is your roof ready for winter?', ['Repairs and new roofs', 'Eavestroughs and vents']),
  t('plumbing', 'Plumbing', 'poster', 'poster', '#0B4F8A', '#FFD23F', 'Leaky tap? Slow drain?', ['Leaks and drains', 'Taps, toilets and water heaters']),
  t('hvac', 'Heating and cooling', 'band', 'modern', '#123F63', '#FF8A3D', 'Warm in winter. Cool in summer.', ['Furnaces and heat pumps', 'Air conditioning', 'Yearly tune-ups']),
  t('cleaning', 'Cleaning', 'frame', 'modern', '#0F7C86', '#FFD166', 'Come home to a clean house', ['Weekly or one time', 'Move-in and move-out', 'You pick the rooms']),
  t('real-estate', 'Real estate', 'frame', 'classic', '#1E2A3A', '#D9B26A', 'Thinking of selling?', ['Ask what your home is worth', 'Talk to someone who works nearby']),
  t('dental', 'Dental', 'band', 'modern', '#0A6C8F', '#A8E6CF', 'A new dentist in your neighbourhood', ['Check-ups and cleanings', 'Children and adults']),
  t('health', 'Health and wellness', 'frame', 'classic', '#34615B', '#F2C6A0', 'Make time to feel better', ['Book by phone or online']),
  t('fitness', 'Gym or fitness', 'poster', 'poster', '#1B1B1F', '#C6F135', 'Start strong this month', ['Classes and open gym', 'All levels']),
  t('tutoring', 'Tutoring', 'band', 'modern', '#3B3A8F', '#FFCB47', 'Help with homework, close to home', ['Math, reading and science', 'In person or online']),
  t('daycare', 'Daycare', 'frame', 'modern', '#C2410C', '#FDE68A', 'A happy place to learn and play', ['Ask for a visit', 'Ask about open spaces']),
  t('auto', 'Auto service', 'diagonal', 'poster', '#1F2937', '#EF4444', 'Time for a tune-up?', ['Brakes, tires and oil', 'Seasonal tire change']),
  t('renovation', 'Renovation', 'diagonal', 'modern', '#4A3426', '#F2B134', 'The kitchen you keep picturing', ['Kitchens and bathrooms', 'Basements and decks']),
  t('pest-control', 'Pest control', 'poster', 'modern', '#7A1F1F', '#F4E04D', 'Keep unwanted guests out', ['Ants, wasps and mice', 'Inside and outside']),
  t('retail', 'Retail store', 'poster', 'classic', '#6B2150', '#F9C5D1', 'Come in and look around', ['New this season', 'Gifts and cards']),
  t('other', 'Any business', 'band', 'modern', '#125C8C', '#FFD23F', 'Hello, neighbour', ['What you do', 'Why people call you'])
];

export function startDesign(industry: string, keep: Partial<Design> = {}): Design {
  const p = TEMPLATES.find((x) => x.id === industry) ?? TEMPLATES[TEMPLATES.length - 1]!;
  return { v: 1, slot: 'door_hanger', size: '4x11', business: 'Your business', phone: '', web: '', address: '', offer: 'Your offer here', code: '', fine: '', qr: '', qrLabel: 'Scan me', back: true, backTitle: 'What we do', backText: '',
    ...keep, style: p.style, industry: p.id, face: p.face, main: p.main, accent: p.accent, headline: p.headline, points: [...p.points] };
}

const words = (v: unknown, max: number): string => (typeof v === 'string' ? v.replace(/[\u0000-\u0009\u000b-\u001f\u007f\u200b-\u200f\u2028-\u202e\u2060-\u2069\ufeff]/g, ' ').slice(0, max) : '');
const among = <T extends string>(v: unknown, list: ReadonlyArray<{ id: T }>, d: T): T => list.find((x) => x.id === v)?.id ?? d;
/** A design from outside (a request body, the browser's store, a phone): known keys, known choices, capped lengths. */
export function readDesign(raw: unknown): Design | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>, base = startDesign('other');
  if (r.v !== 1) return null;
  return { v: 1, slot: among(r.slot, SLOTS, 'door_hanger'), size: among(r.size, SIZES, '4x11'), style: among(r.style, STYLES, 'band'), face: among(r.face, HEAD_FACES, 'modern'), industry: among(r.industry, TEMPLATES, 'other'),
    main: isColour(r.main) ? r.main : base.main, accent: isColour(r.accent) ? r.accent : base.accent,
    business: words(r.business, LIMITS.business), headline: words(r.headline, LIMITS.headline), offer: words(r.offer, LIMITS.offer), code: words(r.code, LIMITS.code), fine: words(r.fine, LIMITS.fine),
    points: (Array.isArray(r.points) ? r.points : []).slice(0, LIMITS.points).map((p) => words(p, LIMITS.point)),
    phone: words(r.phone, LIMITS.phone), web: words(r.web, LIMITS.web), address: words(r.address, LIMITS.address), qr: words(r.qr, LIMITS.qr).trim(), qrLabel: words(r.qrLabel, LIMITS.qrLabel),
    back: r.back === true, backTitle: words(r.backTitle, LIMITS.backTitle), backText: words(r.backText, LIMITS.backText) };
}
