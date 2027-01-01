import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Text, View } from 'react-native';
import { go } from '../../nav';
import { getToken } from '../../session';
import { BackInSight, Button, Field, H2, Note, P, Row, success, TextLink, useTheme } from '../../ui';
import { brandInk, space, type } from '../../theme';
import { acct, Check, Chips, KV, MultiChips, Loading, Missing, Says, Section, useLoad, type Said } from './controls';
import type { Estimate, EstimateConfig, RequestOptions } from './api';
import { campaignConfig, dollars, EMAIL, requestMissing, type Need } from './util';
import { Availability } from '../results/Availability';
import { isFull, isTaken, PICKED_MESSAGE, pickedNote, pickRun, type RequestStart } from '../results/model';
import { useUnsentForm } from '@almash/kit/leads/app';
import { unsent } from './unsent';
import { APPLE_RELAY_NOTE, isAppleRelay } from '@almash/kit/forms/apple-relay';

type Props = { props?: Record<string, string | number | boolean | null> };
const MARKETING = 'Send me AdRunners tips and offers by email. You can unsubscribe with one click.';
const longDay = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-CA', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' });
export const runLabel = (r: { run_date: string; open_slots: number; capacity: number }) => `${longDay(r.run_date)} (${r.open_slots < 1 ? 'full' : `${r.open_slots} of ${r.capacity} slots open`})`;

/** A signed-in advertiser never types what their account knows: the empty boxes are filled from it, a box with words is left alone. */
function useMe(fill: (me: { name: string; business: string; email: string; phone: string }) => void) {
  useEffect(() => {
    let here = true;
    void getToken().then(async (t) => {
      const r = t ? await acct.account() : null;
      if (here && r?.ok) fill({ name: r.data.name ?? '', business: r.data.business_name ?? '', email: r.data.email ?? '', phone: r.data.phone ?? '' });
    });
    return () => { here = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}
const blanks = <T extends { name: string; business: string; email: string; phone: string }>(p: T, me: { name: string; business: string; email: string; phone: string }): T =>
  ({ ...p, name: p.name || me.name, business: p.business || me.business, email: p.email || me.email, phone: p.phone || me.phone });

/** Name, business, email and phone with the website's rules; returns what the form needs to send and show. */
function useContactFields(withBusiness: boolean, form: string | null, about = '/') {
  const [f, setF] = useState({ name: '', business: '', email: '', phone: '' });
  useMe((me) => setF((p) => blanks(p, me)));
  const set = (k: keyof typeof f) => (v: string) => setF((p) => ({ ...p, [k]: v }));
  const keep = useUnsentForm(unsent, form ?? '', about, f), left = form ? keep.left : undefined;
  const missing = [!f.name.trim() && 'your name', withBusiness && !f.business.trim() && 'your business name', !EMAIL.test(f.email.trim()) && 'a valid email address'].filter((x): x is string => !!x);
  const fields = (
    <>
      <Field label="Your name" value={f.name} onChangeText={set('name')} onBlur={left} autoComplete="name" textContentType="name" maxLength={120} />
      <Field label={withBusiness ? 'Business name' : 'Business name (optional)'} value={f.business} onChangeText={set('business')} autoComplete="organization" maxLength={160} />
      <Field label="Email address" value={f.email} onChangeText={set('email')} onBlur={left} keyboardType="email-address" autoComplete="email" textContentType="emailAddress" autoCapitalize="none" autoCorrect={false} maxLength={254} />
      {isAppleRelay(f.email) ? <Note kind="warn">{APPLE_RELAY_NOTE}</Note> : null}
      <Field label="Phone (optional)" value={f.phone} onChangeText={set('phone')} onBlur={left} keyboardType="phone-pad" autoComplete="tel" maxLength={32} />
    </>);
  return { f, fields, missing, sent: keep.sent };
}

const SERVICES = ['Door Hanger Printing + Distribution', 'Printing Only', 'Distribution Only', 'Campaign Landing Page', 'Not Sure - Need Advice'];

/** The contact form of the home page and /contact. Same fields, same words as the website. */
export function ContactForm(_: Props) {
  const { fields, f, missing, sent } = useContactFields(true, 'contact', '/contact');
  const [service, setService] = useState(''); const [message, setMessage] = useState(''); const [consent, setConsent] = useState(false);
  const [tried, setTried] = useState(false); const [busy, setBusy] = useState(false); const [said, setSaid] = useState<Said>(null); const [done, setDone] = useState(false);
  const all = [...missing, ...(service ? [] : ['the service you need'])];
  async function send() {
    setTried(true);
    if (all.length) return;
    setBusy(true); setSaid(null);
    const r = await acct.lead({ kind: 'contact', name: f.name, business_name: f.business, email: f.email, phone: f.phone, service, message, consent_marketing: consent });
    setBusy(false);
    if (r.ok) { sent(); success(); setDone(true); } else setSaid({ kind: 'bad', text: r.error });
  }
  if (done) return <BackInSight><Section title="Message Received"><P quiet>We'll be in touch within 1 business day.</P></Section></BackInSight>;
  return (
    <Section title="Ready to Run a Campaign?">
      <P quiet>Tell us about your business and the neighbourhoods you want to reach. We'll follow up with availability, campaign options, and pricing.</P>
      {fields}
      <Chips label="Service needed" value={service} onChange={setService} options={SERVICES.map((s) => ({ id: s, label: s }))} />
      <Field label="Message (optional)" value={message} onChangeText={setMessage} multiline numberOfLines={4} maxLength={2000} />
      <Check label={MARKETING} value={consent} onChange={setConsent} />
      <Missing items={all} tried={tried} />
      <Says said={said} />
      <Button title="Send message" onPress={send} busy={busy} />
    </Section>
  );
}

/** The estimate form: sent with the calculator's choices (or none). */
export function EstimateForm({ config, summary, onDone }: { config: EstimateConfig; summary?: Estimate | null; onDone?: () => void }) {
  const { fields, f, missing, sent } = useContactFields(true, 'estimate', '/');
  const [consent, setConsent] = useState(false); const [tried, setTried] = useState(false); const [busy, setBusy] = useState(false); const [said, setSaid] = useState<Said>(null); const [done, setDone] = useState(false);
  async function send() {
    setTried(true);
    if (missing.length) return;
    setBusy(true); setSaid(null);
    const r = await acct.lead({ kind: 'estimate', name: f.name, business_name: f.business, email: f.email, phone: f.phone, config, consent_marketing: consent });
    setBusy(false);
    if (r.ok) { sent(); success(); setDone(true); } else setSaid({ kind: 'bad', text: r.error });
  }
  if (done) return <BackInSight><Section title="Inquiry Sent!"><P quiet>We've received your estimate and will be in touch within 1 business day with confirmed pricing and availability for your area.</P>{onDone ? <Button kind="quiet" title="Close" onPress={onDone} /> : null}</Section></BackInSight>;
  return (
    <Section title="Submit Your Estimate as an Inquiry">
      <P quiet>We'll review your campaign configuration and follow up with confirmed pricing and availability.</P>
      <View><KV k="Service Type" v={config.tab} /><KV k="Size" v={config.size} /><KV k="Colour" v={config.color} /><KV k="Sides" v={config.sides} /><KV k="Paper" v={config.paper} />
      <KV k="Print Quantity" v={config.printQuantity?.toLocaleString('en-CA')} /><KV k="Areas" v={config.areas?.join(', ')} /><KV k="Door Quantity" v={config.distQuantity?.toLocaleString('en-CA')} /><KV k="Frequency" v={config.frequency} />
      {summary ? <KV k="Estimated total" v={dollars(summary.total)} strong /> : null}</View>
      {fields}
      <Check label={MARKETING} value={consent} onChange={setConsent} />
      <Missing items={missing} tried={tried} />
      <Says said={said} />
      <Button title="Send my estimate" onPress={send} busy={busy} />
    </Section>
  );
}

/** The instant estimate (pricing calculator) of the home page. Prices come from the server, from the same rate card as the website. */
export function CalculatorForm(_: Props) {
  const opts = useLoad(() => acct.requestOptions(), []);
  const o = opts.data;
  if (!o) return opts.error ? <Note kind="bad">{opts.error}</Note> : <Loading />;
  return <Calculator o={o} />;
}
const pick = (keys: string[], want: string) => (keys.includes(want) ? want : keys[0] ?? '');
function Calculator({ o }: { o: RequestOptions }) {
  const keys = (r: Record<string, number>) => Object.keys(r);
  const sizes = keys(o.card.print_base), colors = keys(o.card.color_mult), sides = keys(o.card.sides_mult), papers = keys(o.card.paper_add), freqs = keys(o.card.freq_mult), areaNames = o.areas.map((a) => a.name);
  const [tab, setTab] = useState<EstimateConfig['tab']>('Bundle Both');
  const [size, setSize] = useState(pick(sizes, '4x9')), [color, setColor] = useState(pick(colors, 'Full Colour')), [side, setSide] = useState(pick(sides, 'Double Sided')), [paper, setPaper] = useState(pick(papers, 'Standard'));
  const [printQty, setPrintQty] = useState('2500'), [distQty, setDistQty] = useState('2500'), [areas, setAreas] = useState<string[]>(areaNames.includes('Mississauga') ? ['Mississauga'] : areaNames.slice(0, 1)), [freq, setFreq] = useState(pick(freqs, 'One-Time'));
  const [est, setEst] = useState<Estimate | null>(null); const [open, setOpen] = useState(false);
  const showPrint = tab !== 'Distribution', showDist = tab !== 'Printing';
  const config: EstimateConfig = useMemo(() => ({ tab, ...(showPrint && { size, color, sides: side, paper, printQuantity: Number(printQty) || 0 }), ...(showDist && { areas, distQuantity: Number(distQty) || 0, frequency: freq }) }), [tab, size, color, side, paper, printQty, distQty, areas, freq, showPrint, showDist]);
  const seq = useRef(0);
  useEffect(() => {
    const n = ++seq.current;
    const t = setTimeout(() => { acct.estimate(config).then((r) => { if (n === seq.current && r.ok) setEst(r.data); }); }, 350);
    return () => clearTimeout(t);
  }, [config]);
  const opt = (a: string[]) => a.map((x) => ({ id: x, label: x }));
  return (
    <Section title="Get an Instant Estimate">
      <P quiet>Configure your campaign below and get a ballpark price. When you're ready, submit it directly as an inquiry.</P>
      <Chips label="Service" value={tab} onChange={setTab} options={(['Printing', 'Distribution', 'Bundle Both'] as const).map((t) => ({ id: t, label: t }))} />
      {showPrint ? (<>
        <H2>Printing Options</H2>
        <Chips label="Size" value={size} onChange={setSize} options={opt(sizes)} /><Chips label="Print Colour" value={color} onChange={setColor} options={opt(colors)} />
        <Chips label="Print Sides" value={side} onChange={setSide} options={opt(sides)} /><Chips label="Paper" value={paper} onChange={setPaper} options={opt(papers)} />
        <Field label="Print Quantity" value={printQty} onChangeText={(v) => setPrintQty(v.replace(/\D/g, ''))} keyboardType="number-pad" maxLength={6} />
      </>) : null}
      {showDist ? (<>
        <H2>Distribution Options</H2>
        <MultiChips label="Areas" values={areas} onChange={setAreas} options={opt(areaNames)} />
        <Field label="Door Quantity" value={distQty} onChangeText={(v) => setDistQty(v.replace(/\D/g, ''))} keyboardType="number-pad" maxLength={6} />
        <Chips label="Frequency" value={freq} onChange={setFreq} options={opt(freqs)} />
      </>) : null}
      <View accessibilityLiveRegion="polite" style={{ gap: space.xs }}>
        {est ? (<>
          <KV k="Printing" v={showPrint ? dollars(est.printPrice) : null} /><KV k="Distribution" v={showDist ? dollars(est.distPrice) : null} />
          <KV k="Bundle discount" v={est.bundleDiscount ? `-${dollars(est.bundleDiscount)}` : null} /><KV k="Estimated total" v={dollars(est.total)} strong />
          {est.nudge ? <View style={{ gap: space.xs }} accessibilityRole="summary" testID="estimate-upsell"><P>{est.nudge.text}</P><Button kind="quiet" title={est.nudge.button} onPress={() => setPrintQty(String((Number(printQty) || 0) + est.nudge!.addQty))} /></View> : null}
        </>) : null}
      </View>
      <P quiet>{o.estimate_note}</P>
      {open ? <EstimateForm config={config} summary={est} onDone={() => setOpen(false)} /> : <Button title="Submit as an inquiry" onPress={() => setOpen(true)} />}
    </Section>
  );
}

/** The short form on a place page without a run: a lead tagged with the place and the service asked for. */
export function AreaLeadForm({ props }: Props) {
  const place = String(props?.place ?? ''), service = String(props?.service ?? '');
  const { f, fields, missing, sent } = useContactFields(false, 'place_lead', '/app');
  const [consent, setConsent] = useState(false); const [busy, setBusy] = useState(false); const [said, setSaid] = useState<Said>(null); const [done, setDone] = useState(false);
  const need = [...missing.filter((m) => m !== 'your business name')];
  async function send() {
    if (need.length) return setSaid({ kind: 'bad', text: `Still needed: ${need.join(', ')}.` });
    setBusy(true); setSaid(null);
    const r = await acct.lead({ kind: 'place_lead', name: f.name, email: f.email, business_name: f.business, service, message: `Asked for a run in ${place} (${service}).`, consent_marketing: consent });
    setBusy(false);
    if (r.ok) { sent(); success(); setDone(true); } else setSaid({ kind: 'bad', text: r.error });
  }
  if (done) return <BackInSight><Note kind="ok">Thanks. We will write to you when a run opens in {place}.</Note></BackInSight>;
  return (
    <View style={{ gap: space.m }}>
      {fields}
      <Check label={MARKETING} value={consent} onChange={setConsent} />
      <Says said={said} />
      <Button title={`Ask for a run in ${place}`} onPress={send} busy={busy} />
    </View>
  );
}

/** The slot request: area, slot type, run date, industry, quantity and who to reply to. What is missing is listed beside the send button and nothing typed is lost. */
export function RequestForm({ props, start = null }: Props & { start?: RequestStart | null }) {
  const opts = useLoad(() => acct.requestOptions(), []);
  const o = opts.data;
  if (!o) return opts.error ? <Note kind="bad">{opts.error}</Note> : <Loading />;
  return <RequestFormBody o={o} start={start} initial={{ area: String(props?.area ?? ''), run: String(props?.run ?? ''), promo: String(props?.promo ?? ''), ref: String(props?.ref ?? ''), industry: String(props?.industry ?? ''), qty: Number(props?.qty) || 0, slot: String(props?.slot ?? ''), need: props?.need === 'delivery' ? 'delivery' : 'both', pick: String(props?.pick ?? '') }} />;
}

export function RequestFormBody({ o, initial, start = null }: { o: RequestOptions; start?: RequestStart | null; initial: { area: string; run: string; promo: string; ref: string; industry?: string; qty?: number; slot?: string; need?: Need; pick?: string } }) {
  const hold = start?.hold, was = start?.initial ?? {};
  const [f, setF] = useState({ area: o.areas.some((a) => a.slug === initial.area) ? initial.area : '', run: initial.run, slot: (o.slot_types.find((t) => t.id === (was.slot || initial.slot)) ?? o.slot_types[0])?.id ?? '',
    industry: o.industries.find((i) => i.id === (was.industry || initial.industry))?.id ?? '', quantity: was.quantity ?? String(initial.qty && initial.qty >= o.card.qty_min && initial.qty <= o.card.qty_max ? initial.qty : 2500), need: (was.need === 'delivery' || initial.need === 'delivery' ? 'delivery' : 'both') as Need, artwork: 'ready', months: '1',
    promo: initial.promo.toUpperCase().slice(0, 24), referral: initial.ref.slice(0, 12), landing: was.landing ?? false, name: was.name ?? '', business: was.business ?? '', email: was.email ?? '', phone: was.phone ?? '', message: '' });
  const [consent, setConsent] = useState(false); const [tried, setTried] = useState(false); const [busy, setBusy] = useState(false); const [said, setSaid] = useState<Said>(null);
  const set = <K extends keyof typeof f>(k: K) => (v: (typeof f)[K]) => setF((p) => ({ ...p, [k]: v }));
  useMe((me) => setF((p) => blanks(p, me)));
  const area = o.areas.find((a) => a.slug === f.area);
  const run = area?.runs.find((r) => r.id === f.run);
  const qty = Math.round(Number(f.quantity));
  // REQ-148: a kind was pressed (here, or in the link that opened this form) and we pick the run
  const [kind, setKind] = useState(''); const [hand, setHand] = useState(false); // hand: they chose a run themselves since, so it is never moved
  function pick(code: string) {
    const best = pickRun(o.areas, o.card.area_mult, f.industry), slot = code === 'delivery' ? o.slot_types[0]?.id : o.slot_types.find((t) => t.id === code)?.id;
    if (!best || !slot) return;
    setKind(code); setHand(false); setF((p) => ({ ...p, area: best.area.slug, run: best.run.id, slot, need: code === 'delivery' ? 'delivery' : 'both', quantity: String(o.card.qty_min) }));
  }
  useEffect(() => { if (initial.pick && !hold) pick(initial.pick); // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initial.pick]);
  const ours = !!kind && !hand && !!run;
  const setIndustry = (industry: string) => setF((p) => { const next = ours ? pickRun(o.areas, o.card.area_mult, industry) : null; return { ...p, industry, ...(next ? { area: next.area.slug, run: next.run.id } : {}) }; });
  const kinds = kind || hold || initial.area || initial.run ? [] : o.kinds ?? [];
  const taken = !!run && isTaken(run, f.industry, hold);
  const missing = requestMissing({ area: f.area, hasRuns: !!area && area.runs.length > 0, run: f.run, runFull: !!run && isFull(run, hold), industry: f.industry, taken, qty, qtyMin: o.card.qty_min, qtyMax: o.card.qty_max, name: f.name, business: f.business, email: f.email });
  const saving = o.bundle_tiers.filter(([n]) => Number(f.months) >= n).reduce((m, [, bp]) => Math.max(m, bp), 0) / 100;
  const [price, setPrice] = useState<Estimate | null>(null); const [extras, setExtras] = useState(!!(initial.promo || initial.ref));
  useEffect(() => {
    if (!area || !Number.isFinite(qty) || qty < o.card.qty_min || qty > o.card.qty_max) { setPrice(null); return; }
    const t = setTimeout(() => { acct.estimate(campaignConfig(o.card, area.name, qty, f.need)).then((r) => { if (r.ok) setPrice(r.data); }); }, 350);
    return () => clearTimeout(t);
  }, [area, qty, o.card, f.need]);
  const keep = useUnsentForm(unsent, 'slot_request', '/request', f);
  const saved = useRef('');
  function saveDraft() {
    keep.left();
    const email = f.email.trim();
    if (!EMAIL.test(email) || saved.current === email) return;
    saved.current = email;
    void acct.draft({ email, name: f.name.trim() || undefined, area: f.area || undefined, run_id: f.run || undefined, promo: f.promo.trim() || undefined });
  }
  async function send() {
    setTried(true); setSaid(null);
    if (missing.length) return;
    setBusy(true);
    const r = await acct.lead({ kind: 'slot_request', hold: hold?.token, area: f.area, run_id: f.run || undefined, slot_type: f.slot, industry: f.industry, quantity: qty,
      config: campaignConfig(o.card, area?.name ?? '', qty, f.need),
      landing_page: f.landing, months: f.months, promo: f.promo.trim() || undefined, referral: f.referral.trim().toUpperCase() || undefined, name: f.name, business_name: f.business, email: f.email, phone: f.phone,
      message: [f.need === 'delivery' ? 'Delivery only: brings printed pieces.' : f.artwork === 'ready' ? 'Artwork: print-ready file on hand.' : f.artwork === 'self' ? 'Artwork: making it with the designer in the app.' : 'Artwork: needs help with design.', ours && !taken && PICKED_MESSAGE, f.message].filter(Boolean).join(' '),
      service: o.slot_types.find((t) => t.id === f.slot)?.name, consent_marketing: consent });
    setBusy(false);
    if (r.ok && r.data.token) { keep.sent(); success(); go(`/my-request/${r.data.token}?sent=1`); } else setSaid({ kind: 'bad', text: r.ok ? 'We could not send that just now. Try again in a moment.' : r.error });
  }
  const months = [1, 2, 3, 6, 12].filter((n) => n <= o.months_max);
  return (
    <View style={{ gap: space.l }}>
      {kinds.length ? <Section title="Pick a kind, we pick the run">{kinds.map((k, i) => <Row key={k.code} title={k.label} detail={k.detail} last={i === kinds.length - 1} {...(k.open ? { onPress: () => pick(k.code) } : {})} />)}</Section> : null}
      <Step n={1} title="Your run" lead="Where, when and how many doors.">
        {ours && area && run && !taken && !isFull(run, hold) ? <Note kind="ok">{pickedNote(area.name, longDay(run.run_date))}</Note> : null}
        <Chips label="Area" value={f.area} onChange={(v) => { setHand(true); setF((p) => ({ ...p, area: v, run: '' })); }} options={o.areas.map((a) => ({ id: a.slug, label: a.name }))} />
        <Chips label="Your industry" value={f.industry} onChange={setIndustry} options={o.industries.map((i) => ({ id: i.id, label: `${i.name}${run && isTaken(run, i.id, hold) ? ' (taken on this run)' : ''}` }))} />
        {area ? <Chips label="Run date" value={f.run} onChange={(v) => { setHand(true); set('run')(v); }} options={area.runs.map((r) => ({ id: r.id, label: hold?.run_id === r.id ? `${runLabel(r).replace(/ \(.*/, '')} (held for you)` : runLabel(r) }))} /> : <P quiet>Choose an area to see the run dates.</P>}
        {area && area.runs.length === 0 ? <P quiet>No dates yet, we will suggest one.</P> : null}
        <Availability o={o} area={area} run={run} industry={f.industry} who={f} hold={hold} onPick={(a, r) => { setHand(true); setF((p) => ({ ...p, area: a, run: r })); }} />
        <Field label="How many doors" value={f.quantity} onChangeText={(v) => set('quantity')(v.replace(/\D/g, ''))} keyboardType="number-pad" maxLength={6} />
      </Step>
      <Step n={2} title="Your piece" lead={f.need === 'delivery' ? 'Send us the printed pieces before the run date.' : 'No artwork yet is fine. You approve a proof before we print.'}>
        <Chips label="What do you need" value={f.need} onChange={set('need')} options={[{ id: 'both', label: 'Print and deliver' }, { id: 'delivery', label: 'Delivery only, I have the pieces' }]} />
        <TextLink onPress={() => go('/#calculator')}>Printing only? Price it in the calculator</TextLink>
        <Chips label="Slot type" value={f.slot} onChange={set('slot')} options={o.slot_types.map((t) => ({ id: t.id, label: t.name }))} />
        {f.need === 'both' ? <Chips label="Artwork" value={f.artwork} onChange={set('artwork')} options={[{ id: 'ready', label: 'I have print-ready artwork' }, { id: 'help', label: 'I need help with design' }, { id: 'self', label: 'I will make it with your designer' }]} /> : null}
        <Check label="Add a campaign landing page for the QR code on my piece." value={f.landing} onChange={set('landing')} />
        {extras ? (<>
          <Chips label="How many months" value={f.months} onChange={set('months')} options={months.map((n) => ({ id: String(n), label: n === 1 ? 'One run' : `${n} months, one run a month` }))} />
          <P quiet>{saving > 0 ? `${f.months} slots in one campaign save ${saving} percent on each slot.` : 'Book two months or more and each slot costs less.'}</P>
          <TextLink onPress={() => go('/bundles')}>How bundles work</TextLink>
          <Field label="Promo code (optional)" value={f.promo} onChangeText={(v) => set('promo')(v.toUpperCase())} autoCapitalize="characters" maxLength={24} />
          <Field label="Referral code (optional)" value={f.referral} onChangeText={set('referral')} autoCapitalize="characters" maxLength={12} />
          <TextLink onPress={() => go('/partners')}>Our referral program</TextLink>
        </>) : <Button kind="quiet" title="More than one month, or a code" onPress={() => setExtras(true)} />}
      </Step>
      <Step n={3} title="Who do we reply to" lead="A person reads this and answers. Nothing is charged now.">
        <Field label="Your name" value={f.name} onChangeText={set('name')} onBlur={keep.left} autoComplete="name" textContentType="name" maxLength={120} />
        <Field label="Business name" value={f.business} onChangeText={set('business')} autoComplete="organization" maxLength={160} />
        <View>
          <Field label="Email" value={f.email} onChangeText={set('email')} onBlur={saveDraft} keyboardType="email-address" autoComplete="email" textContentType="emailAddress" autoCapitalize="none" autoCorrect={false} maxLength={254} />
          {isAppleRelay(f.email) ? <Note kind="warn">{APPLE_RELAY_NOTE}</Note> : null}
          <P quiet>If you do not finish, we send one reminder email with a link back.</P>
        </View>
        <Field label="Phone (optional)" value={f.phone} onChangeText={set('phone')} onBlur={keep.left} keyboardType="phone-pad" autoComplete="tel" maxLength={32} />
        <Field label="Anything we should know (optional)" value={f.message} onChangeText={set('message')} multiline numberOfLines={3} maxLength={1500} style={{ minHeight: 88, textAlignVertical: 'top' }} />
        <Check label={MARKETING} value={consent} onChange={setConsent} />
      </Step>
      <View accessibilityLiveRegion="polite" style={{ backgroundColor: brandInk.black, borderRadius: 24, padding: space.xl, gap: space.s }} testID="request-summary">
        <Text style={{ color: brandInk.onDark, fontSize: type.h3, fontWeight: '700' }}>{area ? area.name : 'Your slot'}</Text>
        <Text style={{ color: brandInk.onDark2, fontSize: type.small + 1 }}>{run ? runLabel(run) : area ? 'Pick a run date' : 'Pick an area to see dates'}</Text>
        {price && area ? (<>
          <Text style={{ color: brandInk.onDark, fontSize: 34, fontWeight: '700', marginTop: space.s }}>{dollars(price.total)}</Text>
          <Text style={{ color: brandInk.onDark2, fontSize: type.small + 1 }}>{f.need === 'delivery' ? 'Estimate, delivery only.' : `Estimate, printed and delivered. Printing ${dollars(price.printPrice)}, delivery ${dollars(price.distPrice)}${price.bundleDiscount > 0 ? `, bundle discount -${dollars(price.bundleDiscount)}` : ''}.`}</Text>
          <Text style={{ color: brandInk.onDark2, fontSize: type.small, lineHeight: 18 }}>{`${f.need === 'both' ? '4 x 9 inch, full colour, both sides. ' : ''}${o.estimate_note}`}</Text>
        </>) : <Text style={{ color: brandInk.onDark2, fontSize: type.small + 1 }}>Pick an area and a number of doors to see a price.</Text>}
      </View>
      {tried && missing.length ? <View accessibilityLiveRegion="polite"><Note kind="warn">Still needed:</Note>{missing.map((m) => <P key={m} quiet>{`• ${m}`}</P>)}</View> : null}
      <Says said={said} />
      <Button title={busy ? 'Sending your request' : 'Send slot request'} onPress={send} busy={busy} />
      <P quiet>Free to send. It books nothing.</P>
    </View>
  );
}

/** One numbered step of the slot request: the website's step card. */
function Step({ n, title, lead, children }: { n: number; title: string; lead: string; children: ReactNode }) {
  const { c } = useTheme();
  return (
    <View style={{ backgroundColor: c.card, borderRadius: 24, borderWidth: 1, borderColor: c.line, padding: space.l, gap: space.l }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.m }}>
        <View style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: c.ink, alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: c.onInk, fontWeight: '700', fontSize: type.h3 }}>{n}</Text></View>
        <View style={{ flex: 1 }}><Text accessibilityRole="header" style={{ color: c.text, fontSize: type.h3, fontWeight: '700' }}>{title}</Text><P quiet>{lead}</P></View>
      </View>
      {children}
    </View>
  );
}

const PARTNER_KINDS = [['print_shop', 'Print shop'], ['agency', 'Marketing agency'], ['association', 'Business association or BIA'], ['business', 'Local business'], ['other', 'Other']] as const;
/** The referral program's sign-up of /partners: a pending partner for an Admin to approve. Same fields, same words as the website. */
export function PartnerSignupForm(_: Props) {
  const { f, fields, missing } = useContactFields(true, null);   // an application, not a customer
  const [kind, setKind] = useState<string>(''); const [city, setCity] = useState(''); const [message, setMessage] = useState('');
  const [tried, setTried] = useState(false); const [busy, setBusy] = useState(false); const [said, setSaid] = useState<Said>(null); const [done, setDone] = useState(false);
  const all = [...(kind ? [] : ['what kind of business']), ...missing];
  async function send() {
    setTried(true); setSaid(null);
    if (all.length) return;
    setBusy(true);
    const r = await acct.lead({ kind: 'partner_signup', partner_kind: kind, business_name: f.business, name: f.name, email: f.email, phone: f.phone, city, message });
    setBusy(false);
    if (r.ok) { success(); setDone(true); } else setSaid({ kind: 'bad', text: r.error });
  }
  if (done) return <BackInSight><Section title="Thank you. We have your details."><P quiet>A person on our team checks every sign-up and writes to you by email. Once we approve your business, you get your link, your code, a flyer with a QR code and a private page for your referrals.</P></Section></BackInSight>;
  return (
    <Section>
      <Chips label="What kind of business" value={kind} onChange={setKind} options={PARTNER_KINDS.map(([id, label]) => ({ id: id as string, label }))} />
      {fields}
      <Field label="City (optional)" value={city} onChangeText={setCity} autoComplete="postal-address-locality" maxLength={80} />
      <Field label="Anything we should know (optional)" value={message} onChangeText={setMessage} multiline numberOfLines={3} maxLength={1000} />
      <Missing items={all} tried={tried} />
      <Says said={said} />
      <Button title="Send my sign-up" onPress={send} busy={busy} />
      <P quiet>Signing up is free. Nothing is earned until we approve your business, and a slot earns only once it has run and is paid in full.</P>
    </Section>
  );
}
