import { ago, HEALTH_WORDS, replyHealth, type ReplyChannelRow } from '@almash/kit/reply-watch/model';
import { Badge, P } from '../../../ui';
import type { RouteProps } from '../../registry';
import { opsApi } from './native';
import { OpsPage, Panel } from './parts';

/** /staff/reply-channels (Admin only): REQ-108, each reply channel and the messages waiting too long. Same rows and words as the site's table (kit reply-watch model). */
export function StaffReplyChannels({ path }: RouteProps) {
  return (
    <OpsPage path={path.split('?')[0]!} title="Reply channels" load={opsApi.replyChannels} sub="Every message gets a reply within its window. A late one opens a To do.">
      {(rows: ReplyChannelRow[]) => {
        const now = new Date();
        return rows.map((r) => {
          const h = replyHealth(r);
          return (
            <Panel key={r.channel} title={r.label}>
              <Badge kind={h === 'ok' ? 'ok' : h === 'off' ? 'accent' : 'warn'}>{HEALTH_WORDS[h]}</Badge>
              {r.missing && !r.connected ? <P quiet>{r.missing}</P> : null}
              <P>{r.last_in ? `Last message in ${ago(r.last_in, now)}, ${r.last_reply ? `last reply ${ago(r.last_reply, now)}` : 'no reply yet'}` : 'No message yet'}</P>
              <P>{`This week: ${r.code_7d} by code, ${r.assistant_7d} by the assistant, ${r.person_7d} by a person`}</P>
              <P>{`Waiting over ${r.window_minutes} min: ${r.unanswered}`}</P>
            </Panel>);
        });
      }}
    </OpsPage>
  );
}
