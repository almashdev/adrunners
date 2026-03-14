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
    <section className="bg-orange py-4 overflow-hidden">
      <div
        className="flex whitespace-nowrap"
        style={{ animation: 'marquee 28s linear infinite' }}
      >
        {/* Duplicate items for seamless loop */}
        {[...items, ...items].map((item, index) => (
          <span key={index} className="flex items-center">
            <span className="font-display text-sm font-bold uppercase tracking-wide text-white sm:text-base">
              {item}
            </span>
            <span className="mx-4 text-white/60 sm:mx-6">✦</span>
          </span>
        ))}
      </div>
    </section>
  )
}
