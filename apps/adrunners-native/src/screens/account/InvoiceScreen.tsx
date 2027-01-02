import { View } from 'react-native';
import { longDate, money } from '../../api';
import { go } from '../../nav';
import { Button, Columns, Empty, H1, Note, P } from '../../ui';
import type { RouteProps } from '../registry';
import { acct, KV, Loading, Page, Section, useLoad } from './controls';
import { FileButton } from './parts';
import { PaySide } from './SideParts';

/** /invoice/[token]: an invoice to anyone, by the long link of its email. */
export function InvoiceScreen({ params }: RouteProps) {
  const token = params.token ?? '';
  const v = useLoad(() => acct.invoice(token), [token]);
  const i = v.data;
  if (!i) return <Page>{v.error ? <><Empty title={v.missing ? 'That page was not found' : 'Something went wrong'} body={v.error} />{v.missing ? <Button title="AdRunners home page" onPress={() => go('/')} /> : <Button title="Try again" onPress={v.load} />}</> : <Loading />}</Page>;
  return (
    <Page reload={v.load} busy={v.busy}>
      <H1>{`Invoice ${i.number}`}</H1>
      <P quiet>{`For ${i.bill_to}.${i.due_on && i.status === 'open' ? ` Due ${longDate(i.due_on)}.` : ''}`}</P>
      <Columns>
        <Section title="What it is for">
          <View>{i.lines.map((l, n) => <KV key={n} k={l.quantity === 1 ? l.label : `${l.label}: ${l.quantity.toLocaleString('en-CA')} at ${money(l.unit_cents)}`} v={money(l.cents)} />)}
            <KV k="Subtotal" v={money(i.subtotal_cents)} /><KV k={`HST ${i.tax_rate_bp / 100}%`} v={money(i.tax_cents)} /><KV k="Total" v={money(i.total_cents)} strong />
            {i.paid_cents ? <KV k="Paid" v={money(i.paid_cents)} /> : null}{i.status === 'open' && i.paid_cents ? <KV k="Left to pay" v={money(i.owed_cents)} strong /> : null}</View>
          {i.note ? <P>{i.note}</P> : null}
          {i.hst_number ? <P quiet>{`HST ${i.hst_number}`}</P> : null}
        </Section>
        <Section title={i.status === 'open' ? `${money(i.owed_cents)} to pay` : undefined}>
          {i.status === 'void' ? <P>This invoice was taken back, so there is nothing to pay.</P> : i.status === 'paid' ? <Note kind="ok">This invoice is paid. Thank you.</Note> : <>
            {i.told ? <Note kind={i.told.waiting ? 'ok' : 'warn'}>{i.told.message}</Note> : null}
            {i.told?.waiting ? null : <PaySide kind="invoice" token={token} title={`Pay ${money(i.owed_cents)}`} onDone={v.load} />}</>}
          <FileButton title={i.status === 'paid' ? 'Receipt (PDF)' : 'Invoice (PDF)'} path={`/invoice/${token}/file`} filename={`${i.number}.pdf`} signedIn={false} />
        </Section>
      </Columns>
    </Page>
  );
}
