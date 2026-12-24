import { FAQ } from '@/lib/faq'
import { HOME_FAQ as H } from './home-copy'
import { Questions, Section, SectionHead, TextLink } from './Parts'

export function HomeFaq() {
  return <Section id="faq" tone="white"><SectionHead tag={H.tag} title={H.title}><TextLink href="/faq">{H.cta}</TextLink></SectionHead><div className="mt-7"><Questions columns items={FAQ.filter((f) => H.pick.includes(f.question))} /></div></Section>
}
