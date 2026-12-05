import { ChatInbox } from '@almash/kit/chat/inbox';
import { Title } from '@/features/staff/ui';
import { requireStaff } from '@/server/staff';

export const metadata = { title: 'Live chat', robots: { index: false, follow: false } };

// Live chat (0052): visitors waiting for a person come first. Staff reply, take, hand back, add a staff-only note and close.
export default async function Chat() {
  await requireStaff('/staff/chat');
  return (
    <>
      <Title sub="Visitors from adrunners.ca. The assistant answers first and hands over when a person is needed.">Live chat</Title>
      <ChatInbox endpoint="/api/staff/chat" />
    </>
  );
}
