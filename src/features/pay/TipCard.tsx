import { card } from '@/features/site/Page'
import { dollarsCents } from '@/lib/money'
import { rpc } from '@/server/db'
import { tipWords, type TipOffer } from './tip-words'
import { TipForm } from './TipForm'

/** "Leave a tip" on a delivered request (0098). Shows nothing when a tip cannot be left. */
export async function TipCard({ token }: { token: string }) {
  const t = await rpc<TipOffer | null>('my_tip', { p_token: token })
  if (!t) return null
  const w = tipWords(t)
  return (
    <section className={card} aria-labelledby="tip" data-testid="tip-card">
      <h2 id="tip" className="scroll-mt-28 font-display text-xl font-bold text-black">{w.title}</h2>
      <p className="mt-2 text-sm text-mid">{w.body}</p>
      <TipForm token={token} options={t.options.map((o) => ({ value: `${o.percent_bp}:${o.cents}`, label: `${o.percent_bp / 100}%`, amount: dollarsCents(o.cents) }))} />
    </section>
  )
}
