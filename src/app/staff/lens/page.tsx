import '@almash/kit/lens/lens.css';
import { LensPanel } from '@almash/kit/lens';
import { requireLearnAdmin } from '@/features/learn/server';
import { Panel, Title } from '@/features/staff/ui';

// Admin > Lens (REQ-112, kit 0.46.0): where people click and get stuck on the public pages, replays, heat maps and a Watch page on
// a live visitor. Only visitors who chose OK in the cookie notice; nothing typed is kept.
export const metadata = { title: 'Lens', robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';
export default async function LensPage() {
  await requireLearnAdmin('/staff/lens');
  return (
    <>
      <Title sub="Where people click and get stuck on the public pages.">Lens</Title>
      <Panel title="Lens"><LensPanel admin /></Panel>
    </>
  );
}
