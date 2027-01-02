import { useState } from 'react';
import { go } from '../../nav';
import { money } from '../../api';
import { Button, Columns, Empty, Field, H1, P } from '../../ui';
import { DateField } from '../../pick';
import type { RouteProps } from '../registry';
import type { GiftShop } from './api';
import { acct, Check, Chips, Loading, Missing, Page, Says, Section, useLoad, type Said } from './controls';
import { CheckGift } from './SideParts';
import { EMAIL } from './util';

function Buy({ shop }: { shop: GiftShop }) {
  const [pick, setPick] = useState(String(shop.amounts[Math.min(1, shop.amounts.length - 1)] ?? 'other')); const [other, setOther] = useState(false); const [tried, setTried] = useState(false);
  const [f, setF] = useState({ amount: '', buyer_name: '', buyer_email: '', to_name: '', to_email: '', message: '', send_on: '' }); const [busy, setBusy] = useState(false); const [said, setSaid] = useState<Said>(null);
  const set = (k: keyof typeof f) => (v: string) => setF((p) => ({ ...p, [k]: v }));
  const missing = [pick === 'other' && !f.amount.trim() && 'the amount', !f.buyer_name.trim() && 'your name', !EMAIL.test(f.buyer_email.trim()) && 'your email address', other && !f.to_name.trim() && 'their name', other && !EMAIL.test(f.to_email.trim()) && 'their email address'].filter((x): x is string => !!x);
  async function buy() {
    setTried(true); setSaid(null);
    if (missing.length) return;
    setBusy(true);
    const r = await acct.buyGift({ ...f, amount: pick === 'other' ? f.amount : pick, ...(other ? {} : { to_name: '', to_email: '', message: '', send_on: '' }) });
    setBusy(false);
    if (r.ok) go(`/pay/${r.data.link}`); else setSaid({ kind: 'bad', text: r.error });
  }
  return (
    <Section title="Buy a gift card">
      <Chips label="Amount" value={pick} onChange={setPick} options={[...shop.amounts.map((a) => ({ id: String(a), label: `$${a}` })), { id: 'other', label: 'Other' }]} />
      {pick === 'other' ? <Field label={`Dollars, from ${money(shop.min_cents)} to ${money(shop.max_cents)}`} value={f.amount} onChangeText={set('amount')} keyboardType="decimal-pad" maxLength={12} /> : null}
      <Field label="Your name" value={f.buyer_name} onChangeText={set('buyer_name')} autoComplete="name" maxLength={120} />
      <Field label="Your email" value={f.buyer_email} onChangeText={set('buyer_email')} keyboardType="email-address" autoComplete="email" autoCapitalize="none" autoCorrect={false} maxLength={200} />
      <Check label="Email it to someone else" value={other} onChange={setOther} />
      {other ? <>
        <Field label="Their name" value={f.to_name} onChangeText={set('to_name')} maxLength={120} />
        <Field label="Their email" value={f.to_email} onChangeText={set('to_email')} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} maxLength={200} />
        <Field label="A message (optional)" value={f.message} onChangeText={set('message')} multiline numberOfLines={3} maxLength={500} />
        <DateField label="Day to send it (optional)" value={f.send_on} onChange={set('send_on')} /></> : null}
      <Missing items={missing} tried={tried} />
      <Says said={said} />
      <Button title="Continue to payment" onPress={buy} busy={busy} />
    </Section>
  );
}

/** /gift-cards: buy one, and see what is left on one. Not found while they are not on sale and none has money on it. */
export function GiftCardsScreen(_: RouteProps) {
  const v = useLoad(() => acct.giftShop(), []);
  const d = v.data;
  if (!d) return <Page>{v.error ? <><Empty title={v.missing ? 'That page was not found' : 'Something went wrong'} body={v.error} />{v.missing ? <Button title="AdRunners home page" onPress={() => go('/')} /> : <Button title="Try again" onPress={v.load} />}</> : <Loading />}</Page>;
  return (
    <Page reload={v.load}>
      <H1>{d.on ? 'Give a business its first campaign' : 'Your gift card'}</H1>
      <P quiet>{d.on ? 'An AdRunners gift card pays for a flyer or door hanger slot. It does not expire.' : 'Use it on the payment page of a slot, or see what is left on it here.'}</P>
      <Columns>
        {d.on ? <Buy shop={d} /> : null}
        <Section title="What is left on a card"><CheckGift /></Section>
        <Section title="How to use it"><P>Type the code on the payment page of a slot. It pays all of it or a part, and the rest stays on the card.</P><Button kind="quiet" title="Request a slot" onPress={() => go('/request')} /></Section>
      </Columns>
    </Page>
  );
}
