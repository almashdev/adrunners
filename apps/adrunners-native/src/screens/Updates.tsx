import { useCallback, useEffect, useState } from 'react';
import { go } from '../nav';
import { longDate, type Update } from '../api';
import { api } from '../session';
import { useBack } from '../Offline';
import { Card, Empty, Failed, Group, Header, Note, Row, Screen, Skeleton, type IconName } from '../ui';

const icon = (code: string): IconName => (/pa(id|y)|receipt|refund/.test(code) ? 'receipt' : /quote/.test(code) ? 'tag' : /proof|art/.test(code) ? 'palette' : /deliver|run|out/.test(code) ? 'truck' : /cancel/.test(code) ? 'x' : 'bell');

/** Everything that happened on the advertiser's slots, newest first; a line opens its slot. */
export function Updates() {
  const [rows, setRows] = useState<Update[] | null>(null); const [err, setErr] = useState<string | null>(null);
  const [keys, setKeys] = useState<Record<string, string>>({});
  const load = useCallback(async () => {
    const [r, b] = await Promise.all([api.updates(), api.bookings()]);
    if (r.ok) { setRows(r.data.rows); setErr(null); } else setErr(r.error);
    if (b.ok) setKeys(Object.fromEntries(b.data.rows.map((x) => [x.number, x.url.split('/').pop() ?? ''])));
  }, []);
  useEffect(() => { Promise.resolve().then(load); }, [load]);
  useBack(load);
  return (
    <Screen onRefresh={load}>
      <Header title="Updates" />
      {err && rows ? <Note kind="warn">{`${err} The list shows what loaded last.`}</Note> : null}
      {rows === null ? (err ? <Failed text={err} onRetry={load} /> : <Skeleton rows={5} />)
        : rows.length === 0 ? <Card><Empty icon="bell" title="All caught up" body="Quotes, payments, proofs and run updates show here as they happen." /></Card>
        : <Group>{rows.map((u, i) => { const k = u.number ? keys[u.number] : ''; return <Row key={`${u.code}-${u.at}-${i}`} icon={icon(u.code)} title={u.title} detail={`${u.number ? `${u.number}, ` : ''}${longDate(u.at)}`} last={i === rows.length - 1} onPress={k ? () => go(`/my-request/${k}`) : undefined} />; })}</Group>}
    </Screen>
  );
}
