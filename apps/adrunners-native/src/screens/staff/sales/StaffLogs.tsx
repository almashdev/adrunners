import { go } from '../../../nav';
import { Card, P, Row } from '../../../ui';
import { StaffBadge } from '../StaffBadge';
import { StaffGate } from '../StaffGate';
import { when } from '../words';
import { ActButton, Fact, Page, Panel, Small, useRead } from './shared';

interface Logs { activity: Array<{ at: string; kind: string; summary: string; url: string | null; by: string | null }>
  bugs: Array<{ id: string; at: string; page: string | null; body: string; status: string; by: string | null }>
  errors: Array<{ at: string; path: string | null; message: string; count: number }>
  emails: Array<{ at: string; code: string | null; status: string; provider: string | null; attempts: number; error: string | null }> }

/** Logs for every staff role: what happened, problems staff reported, errors browsers hit, and the email outbox (never the address). */
export function StaffLogs() {
  return <StaffGate path="/staff/logs">{(me) => <Body admin={me.role === 'admin'} />}</StaffGate>;
}
function Body({ admin }: { admin: boolean }) {
  const { data: l, err, busy, reload } = useRead<Logs>('logs', {}, ['activity', 'logs']);
  return (
    <Page title="Logs" sub="Newest first. Admins close problem reports." busy={busy} onRefresh={reload} err={err} loaded={!!l}>
      {l ? (
        <>
          <Panel title="Activity">
            {l.activity.length === 0 ? <P quiet>Nothing yet.</P> : l.activity.map((a, i) => <Row key={i} title={a.summary} detail={`${when(a.at)}${a.by ? `, ${a.by}` : ''}`} onPress={a.url ? () => go(a.url!) : undefined} />)}
          </Panel>
          <Panel title="Problem reports">
            {l.bugs.length === 0 ? <P quiet>No reports. Use "Report a problem" at the foot of any page.</P> : l.bugs.map((b) => (
              <Card key={b.id}>
                <P>{b.body}</P>
                <Small>{b.by ?? 'Staff'}, {when(b.at)}{b.page ? `, on ${b.page}` : ''}</Small>
                <StaffBadge status={b.status} />
                {admin && b.status === 'open' ? <ActButton label="Mark fixed" name="bug_close" p={{ id: b.id, to: 'fixed' }} onDone={reload} /> : null}
              </Card>))}
          </Panel>
          <Panel title="Errors in the browser">
            {l.errors.length === 0 ? <P quiet>No errors caught.</P> : l.errors.map((e, i) => <Fact key={i} k={`${when(e.at)}${e.path ? `, ${e.path}` : ''}`} v={`${e.message} (${e.count})`} />)}
          </Panel>
          <Panel title="Email outbox">
            {l.emails.length === 0 ? <P quiet>No email yet.</P> : l.emails.map((e, i) => <Fact key={i} k={`${when(e.at)}, ${e.code ?? ''}`} v={`${e.status}${e.error ? `: ${e.error}` : ''}${e.provider ? `, ${e.provider}` : ''}, ${e.attempts} tries`} />)}
          </Panel>
        </>) : null}
    </Page>
  );
}
