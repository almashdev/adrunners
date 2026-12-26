// The AdRunners email theme: one layout for every email this business sends (owner rule: every email in the
// business's own brand). Table layout for mail clients, AdRunners blue, system fonts with the site's display font
// first, light and dark. Every value placed in the HTML goes through esc(): nothing a visitor typed is ever markup.

import { CONTENT_END, CONTENT_START } from '@almash/kit/email';

export const BRAND = { name: 'AdRunners', blue: '#2B92D9', blueDark: '#1B7AB8', blueLight: '#E6F3FA', black: '#0d0d0d', cream: '#f5f3ee', mid: '#6b6660', border: '#e4e1da' } as const;
const FONT = "'Plus Jakarta Sans', Inter, -apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";
// Mail apps that follow the phone's dark mode read these classes; the others show the light look. The button keeps its colour.
const DARK = '@media (prefers-color-scheme:dark){.bg{background:#101214!important}.card{background:#1a1d21!important;border-color:#30353b!important}.t{color:#f2f2f0!important}.m{color:#b9bcc0!important}.l{color:#8fcbf2!important}.r{border-color:#30353b!important}.foot{background:#14202a!important}}';

const ESC: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (v: unknown): string => String(v ?? '').replace(/[&<>"']/g, (c) => ESC[c]!);
/** Only http(s) and mailto links on allowed text: a value that is not one becomes '#'. */
export const safeUrl = (u: string): string => (/^(https:\/\/|http:\/\/localhost|http:\/\/127\.0\.0\.1|mailto:)/i.test(u) ? esc(u) : '#');

export type Block =
  | { p: string }
  /** the one thing to do: one per email */ | { button: { label: string; url: string } }
  /** a second thing the reader may want, as a plain link */ | { link: { label: string; url: string } }
  | { rows: Array<[label: string, value: string]> }
  | { list: string[] }
  | { note: string };

export interface EmailInput {
  /** the line shown in the inbox list after the subject */ preheader: string;
  heading: string; blocks: Block[];
  site: { origin: string; supportEmail: string; phone?: string; /** our mailing address, from Settings */ mailAddress?: string; /** the person's own link to their email choices */ prefsUrl?: string };
  /** one line at the foot: why this person gets this email */ why?: string;
  /** marketing emails must carry it; transactional ones never do */ unsubscribeUrl?: string;
  /** staff emails are plain: no hero, no marketing footer */ staff?: boolean;
}
export interface Rendered { html: string; text: string }

function blockHtml(b: Block): string {
  if ('p' in b) return `<p class="t" style="margin:0 0 16px;font:400 16px/1.6 ${FONT};color:${BRAND.black};white-space:pre-line">${esc(b.p)}</p>`;
  if ('note' in b) return `<p class="m" style="margin:0 0 16px;font:400 13px/1.6 ${FONT};color:${BRAND.mid}">${esc(b.note)}</p>`;
  if ('button' in b) return `<table role="presentation" cellspacing="0" cellpadding="0" style="margin:8px 0 24px"><tr><td style="background:${BRAND.blueDark};border-radius:8px"><a href="${safeUrl(b.button.url)}" style="display:inline-block;padding:14px 26px;font:700 16px/20px ${FONT};color:#ffffff;text-decoration:none">${esc(b.button.label)}</a></td></tr></table>`;
  if ('link' in b) return `<p style="margin:0 0 16px;font:600 15px/1.6 ${FONT}"><a class="l" href="${safeUrl(b.link.url)}" style="color:${BRAND.blueDark}">${esc(b.link.label)}</a></p>`;
  if ('list' in b) return `<ul class="t" style="margin:0 0 20px;padding:0 0 0 20px;font:400 16px/1.6 ${FONT};color:${BRAND.black}">${b.list.map((x) => `<li style="margin:0 0 6px">${esc(x)}</li>`).join('')}</ul>`;
  return `<table class="r" role="presentation" cellspacing="0" cellpadding="0" width="100%" style="margin:0 0 20px;border:1px solid ${BRAND.border};border-radius:8px">${b.rows.map(([l, v], i) =>
    `<tr><td class="m r" style="padding:10px 14px;font:600 13px/1.4 ${FONT};color:${BRAND.mid};width:40%;${i ? `border-top:1px solid ${BRAND.border}` : ''}">${esc(l)}</td><td class="t r" style="padding:10px 14px;font:400 14px/1.4 ${FONT};color:${BRAND.black};word-break:break-word;${i ? `border-top:1px solid ${BRAND.border}` : ''}">${esc(v)}</td></tr>`).join('')}</table>`;
}
function blockText(b: Block): string {
  if ('p' in b) return b.p;
  if ('note' in b) return b.note;
  if ('button' in b) return `${b.button.label}: ${b.button.url}`;
  if ('link' in b) return `${b.link.label}: ${b.link.url}`;
  if ('list' in b) return b.list.map((x) => `* ${x}`).join('\n');
  return b.rows.map(([l, v]) => `${l}: ${v}`).join('\n');
}

export function renderEmail(e: EmailInput): Rendered {
  const origin = e.site.origin.replace(/\/$/, '');
  // staff choose their own emails in the portal; an advertiser has a private link to theirs
  const prefs = e.staff ? `${origin}/staff/notifications` : e.site.prefsUrl;
  const footer = [
    ...(e.why ? [e.why] : []),
    ...(e.staff ? [] : [`${BRAND.name}. Door hanger printing and distribution in the Greater Toronto Area.`,
      ...(e.site.mailAddress ? [`${BRAND.name}, ${e.site.mailAddress}`] : []),
      `Questions? Reply to this email${e.site.supportEmail ? ` or write to ${e.site.supportEmail}` : ''}${e.site.phone ? `, or call ${e.site.phone}` : ''}.`])
  ];
  const link = (url: string, label: string) => `<a class="l" href="${safeUrl(url)}" style="color:${BRAND.blueDark}">${esc(label)}</a>`;
  const html = `<!doctype html><html lang="en-CA"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light dark"><meta name="supported-color-schemes" content="light dark"><title>${esc(e.heading)}</title><style>${DARK}</style></head>
<body class="bg" style="margin:0;padding:0;background:${BRAND.cream}">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">${esc(e.preheader)}${'&#847;&zwnj;&nbsp;'.repeat(40)}</div>
<table class="bg" role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:${BRAND.cream}"><tr><td align="center" style="padding:24px 12px">
<table class="card" role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background:#ffffff;border-radius:14px;overflow:hidden;border:1px solid ${BRAND.border}">
<tr><td style="background:${BRAND.black};padding:20px 28px"><a href="${safeUrl(origin)}" style="font:800 22px/1 ${FONT};color:#ffffff;text-decoration:none;letter-spacing:-0.02em">Ad<span style="color:${BRAND.blue}">Runners</span></a></td></tr>
<tr><td style="height:4px;background:${BRAND.blue};font-size:0;line-height:0">&nbsp;</td></tr>
<tr><td style="padding:28px 28px 12px">${CONTENT_START}<h1 class="t" style="margin:0 0 18px;font:800 ${e.staff ? '20px' : '24px'}/1.25 ${FONT};color:${BRAND.black};letter-spacing:-0.01em">${esc(e.heading)}</h1>
${e.blocks.map(blockHtml).join('\n')}${CONTENT_END}</td></tr>
<tr><td class="foot" style="padding:18px 28px 24px;background:${BRAND.blueLight}">
${footer.map((f) => `<p class="m" style="margin:0 0 6px;font:400 12px/1.5 ${FONT};color:${BRAND.mid}">${esc(f)}</p>`).join('')}
<p class="m" style="margin:0;font:400 12px/1.5 ${FONT};color:${BRAND.mid}">${link(origin, origin.replace(/^https?:\/\//, ''))}${e.unsubscribeUrl ? ` &middot; ${link(e.unsubscribeUrl, 'Unsubscribe')}` : ''}${prefs ? ` &middot; ${link(prefs, 'Email choices')}` : ''}</p>
</td></tr></table></td></tr></table></body></html>`;
  const text = [e.heading, '', ...e.blocks.map(blockText).flatMap((t) => [t, '']), '--', ...(e.staff ? [BRAND.name] : []), ...footer, origin, ...(e.unsubscribeUrl ? [`Unsubscribe: ${e.unsubscribeUrl}`] : []), ...(prefs ? [`Email choices: ${prefs}`] : [])].join('\n');
  return { html, text };
}
