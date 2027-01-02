import { useEffect, useState } from 'react';
import { go } from '../../nav';
import { Group, P, Row, SearchField } from '../../ui';
import { acct } from './controls';
import type { Found } from './api';

/** One box over my own requests, invoices, proofs and runs. */
export function AccountSearch() {
  const [q, setQ] = useState(''), [d, setD] = useState<{ q: string; groups: Found[]; error?: string } | null>(null), term = q.trim();
  useEffect(() => {
    if (term.length < 2) return;
    let on = true;
    const t = setTimeout(() => { acct.search(term).then((r) => { if (on) setD(r.ok ? { q: term, groups: r.data.groups } : { q: term, groups: [], error: r.error }); }); }, 300);
    return () => { on = false; clearTimeout(t); };
  }, [term]);
  const shown = term.length >= 2 && d?.q === term ? d : null;
  return (<>
    <SearchField label="A number, an area or a date" value={q} onChange={setQ} />
    {shown?.error ? <P>{shown.error}</P> : shown && !shown.groups.length ? <P quiet>{`Nothing of yours has "${term}" in it. Try a number or an area.`}</P> : null}
    {shown?.groups.map((g) => <Group key={g.key} title={g.label}>{g.rows.map((r, i) => <Row key={r.href + i} title={r.title} detail={r.sub} last={i === g.rows.length - 1} onPress={() => go(r.href)} />)}</Group>)}
  </>);
}
