import Link from 'next/link'
import { Icon } from './icons'
import { QrArt } from './HangerArt'
import { WEB_SUPPORT as W } from './home-copy'
import { Arrow, btnGhost, Section, SectionHead } from './Parts'

/** The add-on: a page for the QR code. The phone is a drawing of such a page. */
export function WebSupport() {
  return (
    <Section id="web-support" tone="white" tight label={W.title}>
      <div className="grid items-center gap-8 rounded-3xl border border-black/10 bg-cream p-5 sm:p-8 lg:grid-cols-[minmax(0,1fr)_300px_minmax(0,0.8fr)] lg:p-10">
        <div>
          <SectionHead tag={W.tag} title={W.title} lead={W.lead} />
          <ul className="mt-5 space-y-2.5">{W.points.map((p) => <li key={p} className="flex gap-3 font-medium text-black/85"><Icon name="check" className="mt-0.5 h-5 w-5 shrink-0 text-brand-dark" />{p}</li>)}</ul>
          <Link href="/contact" className={`${btnGhost} mt-6`}>{W.cta}<Arrow /></Link>
        </div>
        <svg viewBox="0 0 300 330" className="mx-auto h-auto w-full max-w-[260px]" aria-hidden="true">
          <g transform="rotate(-6 70 220)"><rect x="8" y="150" width="118" height="118" rx="12" fill="#fff" /><QrArt x={26} y={168} size={82} /></g><path d="M134 176c18-4 22-16 26-28" fill="none" stroke="#1872ad" strokeWidth="4" strokeDasharray="2 9" strokeLinecap="round" />
          <rect x="140" y="10" width="150" height="308" rx="24" fill="#0d0d0d" /><rect x="148" y="18" width="134" height="292" rx="17" fill="#fff" /><path d="M148 35a17 17 0 0 1 17-17h100a17 17 0 0 1 17 17v75H148z" fill="#1872ad" /><rect x="162" y="48" width="84" height="11" rx="5" fill="#fff" /><rect x="162" y="66" width="58" height="11" rx="5" fill="#fff" /><rect x="162" y="88" width="94" height="6" rx="3" fill="#fff" opacity="0.6" />
          {[126, 156, 186].map((y) => <rect key={y} x="162" y={y} width="106" height="22" rx="6" fill="#f5f3ee" stroke="#000" strokeOpacity="0.12" />)}<rect x="162" y="218" width="106" height="28" rx="8" fill="#1872ad" /><rect x="190" y="229" width="50" height="6" rx="3" fill="#fff" /><circle cx="174" cy="272" r="9" fill="#e6f3fa" /><rect x="190" y="264" width="62" height="6" rx="3" fill="#d6d1c8" /><rect x="190" y="275" width="42" height="6" rx="3" fill="#e6e2da" />
        </svg>
        <div><p className="font-display text-xl font-bold text-black">{W.side[0]}</p><p className="mt-2 leading-relaxed text-black/75">{W.side[1]}</p><p className="mt-3 text-sm leading-relaxed text-mid">{W.side[2]}</p></div>
      </div>
    </Section>
  )
}
