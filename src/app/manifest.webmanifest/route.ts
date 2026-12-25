export const dynamic = 'force-static';
// The web app manifest: lets a phone add AdRunners to its home screen, in AdRunners' own name and colours.
export function GET() {
  return new Response(JSON.stringify({
    name: 'AdRunners', short_name: 'AdRunners', description: 'Door hanger and flyer ad slots for local businesses in the Greater Toronto Area.',
    start_url: '/', scope: '/', display: 'standalone', background_color: '#ffffff', theme_color: '#0d0d0d', lang: 'en-CA',
    icons: [{ src: '/icon-192.png', sizes: '192x192', type: 'image/png' }, { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }]
  }), { headers: { 'content-type': 'application/manifest+json; charset=utf-8', 'cache-control': 'public, max-age=86400' } });
}
