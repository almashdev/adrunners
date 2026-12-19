import '@almash/kit/reply-watch/reply-watch.css';
import { ReplyChannelsTable, type ReplyChannelRow } from '@almash/kit/reply-watch';
import { requireLearnAdmin } from '@/features/learn/server';
import { Panel, Title } from '@/features/staff/ui';
import { rpc } from '@/server/db';

// Admin > Reply channels (REQ-108, kit 0.37.0): each channel, when its last message came in and was answered, who answered this
// week, and how many waited past the window. A message with no reply in 10 minutes also opens a To do (job reply_watch).
export const metadata = { title: 'Reply channels', robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';
export default async function ReplyChannelsPage() {
  await requireLearnAdmin('/staff/reply-channels');
  const rows = await rpc<ReplyChannelRow[]>('reply_channel_matrix', {});
  return (
    <>
      <Title sub="Every message gets a reply within its window. A late one opens a To do.">Reply channels</Title>
      <Panel title="Channels"><ReplyChannelsTable rows={rows} /></Panel>
    </>
  );
}
