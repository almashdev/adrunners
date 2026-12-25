import { ImageResponse } from 'next/og';
import { SITE_DOMAIN } from '@/lib/domain';
import { logoData, OG_SIZE, wrapTitle } from '@almash/kit/seo';

export const dynamic = 'force-dynamic';
// The share image, as a PNG (chat apps and social networks do not show SVG): the page title on the AdRunners
// colours. The title is capped here and drawn as text, never as markup.
export async function GET(req: Request) {
  const title = (new URL(req.url).searchParams.get('title') ?? 'Door Hanger and Flyer Printing and Delivery in the GTA').replace(/[\u0000-\u001f]/g, ' ').slice(0, 120);
  const lines = wrapTitle(title, 26, 3);
  const logo = await logoData('logo-white.svg');
  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', background: '#0d0d0d', color: '#ffffff', padding: 72 }}>
        <div style={{ display: 'flex', fontSize: 40, fontWeight: 700 }}>{logo ? <img src={logo} alt="" width={420} height={66} /> : 'AdRunners'}</div>
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <div style={{ display: 'flex', width: 96, height: 8, background: '#2B92D9', borderRadius: 4, marginBottom: 32 }} />
          {lines.map((l, i) => <div key={i} style={{ display: 'flex', fontSize: 68, fontWeight: 700, lineHeight: 1.12 }}>{l}</div>)}
        </div>
        <div style={{ display: 'flex', fontSize: 30, color: '#b8b8b8' }}>{SITE_DOMAIN}</div>
      </div>
    ),
    { ...OG_SIZE, headers: { 'cache-control': 'public, max-age=86400' } }
  );
}
