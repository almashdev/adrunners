import Link from 'next/link'

export function FinalCTA() {
  return (
    <section className="relative bg-black py-24">
      {/* Radial glow */}
      <div
        className="pointer-events-none absolute left-1/2 top-1/2 h-[500px] w-[500px] -translate-x-1/2 -translate-y-1/2 rounded-full opacity-30"
        style={{
          background:
            'radial-gradient(circle, rgba(232,92,43,0.6) 0%, transparent 60%)',
        }}
      />

      <div className="relative mx-auto max-w-3xl px-4 text-center sm:px-6 lg:px-8">
        <h2 className="font-display text-3xl font-extrabold text-white sm:text-4xl lg:text-5xl">
          Get in the Next Door Hanger Campaign
        </h2>
        <p className="mx-auto mt-6 max-w-xl leading-relaxed text-white/50">
          Reach the right neighbourhoods with a done-for-you print and
          distribution campaign. Slots are limited per area.
        </p>

        <div className="mt-10 flex flex-col items-center justify-center gap-4 sm:flex-row">
          <Link
            href="/contact"
            className="rounded-lg bg-orange px-8 py-4 font-semibold text-white transition-colors hover:bg-orange-dark"
          >
            Contact AdRunners
          </Link>
          <Link
            href="#calculator"
            className="rounded-lg border border-white/20 px-8 py-4 font-semibold text-white transition-colors hover:border-white/40 hover:bg-white/5"
          >
            Get an Estimate
          </Link>
        </div>
      </div>
    </section>
  )
}
