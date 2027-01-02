import { useState } from 'react';
import { View } from 'react-native';
import { Button, Card, Fold, Note, P } from '../../ui';
import { space } from '../../theme';
import type { MonthPaper } from './api';
import { openMonthStatement } from './files';
import { Heading, Pair } from './Shared';

function Month({ token, m, file, open }: { token: string; m: MonthPaper; file: string; open: boolean }) {
  const [busy, setBusy] = useState(false), [bad, setBad] = useState<string | null>(null);
  return (
    <Fold title={m.title} open={open}>
      <View style={{ gap: space.s }}>
        {m.totals.map(([k, v]) => <Pair key={k} label={k} value={v} />)}
        {m.rows.map(([what, day], i) => <View key={i}><P>{what}</P><P quiet>{day}</P></View>)}
        <Button kind="quiet" title={file} busy={busy} onPress={async () => { setBusy(true); setBad(await openMonthStatement(token, m.month)); setBusy(false); }} />
        {bad ? <Note kind="bad">{bad}</Note> : null}
      </View>
    </Fold>
  );
}
/** The monthly statements of a distributor, newest first and open. */
export function Monthly({ token, d }: { token: string; d: { heading: string; intro: string; file: string; months: MonthPaper[] } }) {
  return <Card><View style={{ gap: space.m }}><Heading>{d.heading}</Heading><P quiet>{d.intro}</P>{d.months.map((m, i) => <Month key={m.month} token={token} m={m} file={d.file} open={i === 0} />)}</View></Card>;
}
