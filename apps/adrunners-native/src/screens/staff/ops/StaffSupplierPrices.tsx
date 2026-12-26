import { useCallback } from 'react';
import { View } from 'react-native';
import { bestText, priceText, termLabel, totalText, type QuoteBoard, type QuoteItem, type Quote } from '@almash/kit/supplier-quotes';
import { go } from '../../../nav';
import { Button, Empty, P } from '../../../ui';
import { space } from '../../../theme';
import type { RouteProps } from '../../registry';
import { staffApi } from '../session';
import { Line, OpsPage, Panel, Rows } from './parts';

const state = (q: Quote, i: QuoteItem) => (q.best ? bestText(q, i) : q.ended ? 'Price ended' : !q.verified && q.unit_price !== null ? 'To confirm' : null);
const detail = (q: Quote, i: QuoteItem) => [state(q, i), !i.work && q.price_terms && termLabel(q.price_terms), !i.work && totalText(q, i.quantity), q.lead_time].filter(Boolean).join('. ') || 'Nothing more is known.';

/** /staff/supplier-prices: what suppliers ask for the same thing, side by side. A price is added, checked and confirmed on the site. */
export function StaffSupplierPrices({ path }: RouteProps) {
  const load = useCallback(() => staffApi.read<QuoteBoard>('sourcing'), []);
  return (
    <OpsPage path={path.split('?')[0]!} title="Supplier prices" sub="Compare the prices of suppliers here. Add and confirm a price on the site." topics={['supplier_prices']} load={load}>
      {(b) => {
        const rows = b.items.filter((i) => !i.closed);
        return rows.length === 0 ? <Empty title="Nothing to compare yet" body="It shows here once somebody adds it on the site." /> : <Rows rows={rows} empty="" render={(i) => (
          <Panel title={i.title}>
            {i.spec || i.quantity !== null ? <P quiet>{[i.quantity !== null && !i.work ? `${i.quantity.toLocaleString('en-CA')} wanted` : null, i.spec].filter(Boolean).join('. ')}</P> : null}
            <View style={{ gap: space.s }}>{i.quotes.length ? i.quotes.map((q) => <Line key={q.id} sub={detail(q, i)}>{`${q.supplier}: ${priceText(q) ?? 'No price'}`}</Line>) : <P quiet>No quote yet.</P>}</View>
            {i.about ? <Button kind="quiet" title={i.about.label} onPress={() => go(i.about!.href)} /> : null}
          </Panel>)} />;
      }}
    </OpsPage>
  );
}
