import Link from 'next/link'
import { Icon, IconTile } from './icons'
import { HOW_HEADER, HOW_STEPS, MORE_WAYS, PROOF, PROOF_HEADER } from './home-copy'
import { Arrow, Section, SectionHead } from './Parts'
import { ProofArt } from './ProofArt'

/** The four steps, joined by a line. */
export function HowItWorks({ tag = true }: { tag?: boolean }) {
  return (
    <Section id="how-it-works" tone="white">
      <SectionHead tag={tag ? HOW_HEADER.tag : undefined} title={HOW_HEADER.title} />
      <ol className="steps mt-9 grid gap-x-6 gap-y-7 sm:grid-cols-2 lg:grid-cols-4">
        {HOW_STEPS.map((s, i) => (
          <li key={s.number} className="rv relative grid grid-cols-[3.5rem_minmax(0,1fr)] gap-x-4 sm:block" style={{ ['--i' as string]: i }}>
            <div className="contents items-center gap-3 sm:flex"><span className="relative z-10 row-span-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-black text-white"><Icon name={s.icon} className="h-6 w-6" /></span><span className="relative z-10 bg-white pr-3 font-display text-sm font-extrabold text-brand-dark">Step {i + 1}</span></div>
            <h3 className="font-display text-lg sm:mt-4 font-bold leading-snug text-black">{s.title}</h3>
            <p className="mt-1 text-[0.9375rem] leading-relaxed text-mid sm:mt-1.5">{s.body}</p>
          </li>
        ))}
      </ol>
      <div className="mt-12 rounded-3xl bg-cream p-5 sm:p-8 lg:p-10">
        <SectionHead tag={PROOF_HEADER.tag} title={PROOF_HEADER.title} lead={PROOF_HEADER.lead} />
        <ul className="mt-7 grid gap-4 md:grid-cols-3">
          {PROOF.map((p, i) => (
            <li key={p.title} className="rv overflow-hidden rounded-2xl border border-black/10 bg-white" style={{ ['--i' as string]: i }}>
              <ProofArt kind={p.icon as 'camera' | 'scan' | 'stamp'} />
              <div className="p-5"><h3 className="font-display text-lg font-bold text-black">{p.title}</h3><p className="mt-1.5 text-[0.9375rem] leading-relaxed text-mid">{p.body}</p></div>
            </li>
          ))}
        </ul>
        <ul className="mt-4 grid gap-4 md:grid-cols-3">
          {MORE_WAYS.map((m, i) => (
            <li key={m.href} className="rv flex gap-4 rounded-2xl p-1 md:p-2" style={{ ['--i' as string]: i }}>
              <IconTile name={m.icon} className="!bg-white" />
              <div className="min-w-0"><h3 className="font-display font-bold text-black">{m.title}</h3><p className="mt-1 text-[0.9375rem] leading-relaxed text-mid">{m.body}</p>
                <Link href={m.href} prefetch={false} className="group mt-0.5 inline-flex min-h-[44px] items-center gap-1.5 font-semibold text-brand-dark"><span className="underline underline-offset-4">{m.cta}</span><Arrow /></Link></div>
            </li>
          ))}
        </ul>
      </div>
    </Section>
  )
}
