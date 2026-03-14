import Link from 'next/link'

const stats = [
  { value: '50K+', label: 'Doors hit per campaign' },
  { value: '1:1', label: 'Exclusivity per industry' },
  { value: 'GTA', label: 'Coverage across the region' },
  { value: '2-in-1', label: 'Print + distribute in one' },
]

export function Hero() {
  return (
    <section className="relative min-h-screen bg-black pt-16">
      {/* Line grid overlay */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          backgroundImage: `
            linear-gradient(rgba(255,255,255,0.04) 1px, transparent 1px),
            linear-gradient(90deg, rgba(255,255,255,0.04) 1px, transparent 1px)
          `,
          backgroundSize: '60px 60px',
        }}
      />

      {/* Radial orange glow */}
      <div
        className="pointer-events-none absolute -top-20 -right-20 h-[600px] w-[600px] rounded-full opacity-20"
        style={{
          background:
            'radial-gradient(circle, rgba(232,92,43,0.8) 0%, transparent 70%)',
        }}
      />

      <div className="relative mx-auto max-w-7xl px-4 pt-20 pb-16 sm:px-6 lg:px-8 lg:pt-32">
        {/* Badge */}
        <div className="mb-8 flex justify-center lg:justify-start">
          <div className="inline-flex items-center gap-2 rounded-full border border-white/12 bg-white/6 px-4 py-2">
            <span
              className="h-2 w-2 rounded-full bg-orange"
              style={{ animation: 'pulse-dot 2s ease-in-out infinite' }}
            />
            <span className="text-sm font-medium text-white">
              Now booking GTA campaigns
            </span>
          </div>
        </div>

        {/* Headline */}
        <h1 className="max-w-4xl text-center font-display text-4xl font-extrabold leading-tight text-white sm:text-5xl lg:text-left lg:text-6xl">
          Door Hanger Campaigns That{' '}
          <span className="text-orange">Generate</span> Local Customers
        </h1>

        {/* Subheadline */}
        <p className="mt-6 max-w-2xl text-center text-lg leading-relaxed text-white/58 lg:text-left">
          High-quality printing and reliable neighbourhood distribution — done
          for you. We put your business in front of real households in the areas
          you want to grow.
        </p>

        {/* CTAs */}
        <div className="mt-10 flex flex-col items-center gap-4 sm:flex-row lg:justify-start">
          <Link
            href="/contact"
            className="rounded-lg bg-orange px-8 py-4 text-base font-semibold text-white transition-colors hover:bg-orange-dark"
          >
            Start a Campaign
          </Link>
          <Link
            href="#how-it-works"
            className="rounded-lg border border-white/20 px-8 py-4 text-base font-semibold text-white transition-colors hover:border-white/40 hover:bg-white/5"
          >
            See How It Works
          </Link>
        </div>

        {/* Stats row */}
        <div className="mt-16 border-t border-white/10 pt-10">
          <div className="grid grid-cols-2 gap-8 lg:grid-cols-4">
            {stats.map((stat) => (
              <div key={stat.value} className="text-center lg:text-left">
                <div className="font-display text-3xl font-extrabold text-white">
                  {stat.value}
                </div>
                <div className="mt-1 text-sm text-white/50">{stat.label}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  )
}
