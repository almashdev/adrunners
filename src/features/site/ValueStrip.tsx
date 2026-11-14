const items = [
  'We Handle Printing',
  'We Handle Distribution',
  'Full-Colour, High Quality',
  'Targeted Neighbourhoods',
  'Industry Exclusivity',
  'Done-For-You Execution',
]

export function ValueStrip() {
  return (
    <section className="relative bg-brand-dark py-4 overflow-hidden" aria-hidden="true">
      {/* Subtle inner shadow for depth */}
      <div className="pointer-events-none absolute inset-y-0 left-0 w-16 bg-gradient-to-r from-brand-dark to-transparent z-10" />
      <div className="pointer-events-none absolute inset-y-0 right-0 w-16 bg-gradient-to-l from-brand-dark to-transparent z-10" />

      <div
        className="flex whitespace-nowrap will-change-transform"
        style={{ animation: 'marquee 28s linear infinite' }}
      >
        {[...items, ...items].map((item, index) => (
          <span key={index} className="flex items-center">
            <span className="font-display text-sm font-bold uppercase tracking-widest text-white sm:text-base">
              {item}
            </span>
            <span className="mx-5 text-white/50 sm:mx-7" aria-hidden="true">✦</span>
          </span>
        ))}
      </div>
    </section>
  )
}
