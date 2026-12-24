import { BadgeCheck, Building2, Calculator, ClipboardList, Coins, Share2, Upload, CalendarDays, Camera, Car, Check, Clock, Dog, Dumbbell, Eye, Flower2, GraduationCap, Hammer, HeartPulse, Home, House, Layers, Lock, Mail, MapPin, MousePointerClick, Baby, Palette, PenTool, Phone, PhoneCall, Plus, Printer, QrCode, ShieldCheck, ShoppingBag, Smile, Sparkles, Stamp, Store, Target, Thermometer, Timer, Trophy, Truck, Users, UtensilsCrossed, Wallet, Wrench, Bug, Footprints, type LucideIcon } from 'lucide-react'

// The site's one icon set (lucide). The copy files name an icon by its key, never by a picture character, so the same
// words feed the website and the phone app.
const ICONS = {
  map: MapPin, print: Printer, walk: Footprints, phone: PhoneCall, call: Phone, mail: Mail, eye: Eye, timer: Timer, check: Check, trophy: Trophy, lock: Lock, plus: Plus, camera: Camera, scan: QrCode,
  design: PenTool, palette: Palette, calendar: CalendarDays, clock: Clock, shield: ShieldCheck, badge: BadgeCheck, users: Users, layers: Layers, target: Target, truck: Truck, wallet: Wallet, click: MousePointerClick,
  form: ClipboardList, qr: QrCode, share: Share2, coins: Coins, upload: Upload, pen: PenTool, calculator: Calculator,
  building: Building2, stamp: Stamp, home: Home, sparkle: Sparkles, store: Store,
} satisfies Record<string, LucideIcon>
export type IconName = keyof typeof ICONS

export function Icon({ name, className = 'h-5 w-5' }: { name: string; className?: string }) {
  const I = ICONS[name as IconName] ?? Sparkles
  return <I className={className} strokeWidth={2} aria-hidden="true" />
}

/** A picture for each industry of the slot request (the ids of app.industry); a new industry gets the shop. */
const TRADES: Record<string, LucideIcon> = {
  restaurant: UtensilsCrossed, 'real-estate': House, dental: Smile, landscaping: Flower2, roofing: Home, hvac: Thermometer, plumbing: Wrench, cleaning: Sparkles, fitness: Dumbbell, tutoring: GraduationCap,
  daycare: Baby, auto: Car, renovation: Hammer, 'pest-control': Bug, health: HeartPulse, retail: ShoppingBag, pets: Dog,
}
export function TradeIcon({ id, className = 'h-5 w-5' }: { id: string; className?: string }) {
  const I = TRADES[id] ?? Store
  return <I className={className} strokeWidth={2} aria-hidden="true" />
}

/** The icon in its tinted square, the one way an icon stands beside a heading. */
export function IconTile({ name, dark = false, className = '' }: { name: string; dark?: boolean; className?: string }) {
  return <span className={`inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-xl ${dark ? 'bg-white/10 text-brand' : 'bg-brand-light text-brand-dark'} ${className}`}><Icon name={name} className="h-[22px] w-[22px]" /></span>
}
