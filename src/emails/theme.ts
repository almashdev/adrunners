// The AdRunners email theme: one layout for every email this business sends (owner rule: every email in the
// business's own brand). Table layout for mail clients, AdRunners blue, system fonts with the site's display font
// first. Every value placed in the HTML goes through esc(): nothing a visitor typed is ever markup.

export const BRAND = { name: 'AdRunners', blue: '#2B92D9', blueDark: '#1B7AB8', blueLight: '#E6F3FA', black: '#0d0d0d', cream: '#f5f3ee', mid: '#6b6660', border: '#e4e1da' } as const;
const FONT = "'Plus Jakarta Sans', Inter, -apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";

const ESC: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (v: unknown): string => String(v ?? '').replace(/[&<>"']/g, (c) => ESC[c]!);
/** Only http(s) and mailto links on allowed text: a value that is not one becomes '#'. */
export const safeUrl = (u: string): string => (/^(https:\/\/|http:\/\/localhost|http:\/\/127\.0\.0\.1|mailto:)/i.test(u) ? esc(u) : '#');

export type Block =
  | { p: string }
  | { button: { label: string; url: string } }
  | { rows: Array<[label: string, value: string]> }
  | { note: string };

export interface EmailInput {
  /** the line shown in the inbox list after the subject */ preheader: string;
  heading: string; blocks: Block[];
  site: { origin: string; supportEmail: string; phone?: string; /** the person's own link to their email choices */ prefsUrl?: string };
  /** marketing emails must carry it; transactional ones never do */ unsubscribeUrl?: string;
  /** staff emails are plain: no hero, no marketing footer */ staff?: boolean;
}
export interface Rendered { html: string; text: string }

function blockHtml(b: Block): string {
  if ('p' in b) return `<p style="margin:0 0 16px;font:400 16px/1.6 ${FONT};color:${BRAND.black}">${esc(b.p)}</p>`;
  if ('note' in b) return `<p style="margin:0 0 16px;font:400 13px/1.6 ${FONT};color:${BRAND.mid}">${esc(b.note)}</p>`;
  if ('button' in b) return `<table role="presentation" cellspacing="0" cellpadding="0" style="margin:8px 0 24px"><tr><td style="background:${BRAND.blue};border-radius:8px"><a href="${safeUrl(b.button.url)}" style="display:inline-block;padding:14px 26px;font:700 16px/1 ${FONT};color:#ffffff;text-decoration:none">${esc(b.button.label)}</a></td></tr></table>`;
  return `<table role="presentation" cellspacing="0" cellpadding="0" width="100%" style="margin:0 0 20px;border:1px solid ${BRAND.border};border-radius:8px">${b.rows.map(([l, v], i) =>
    `<tr><td style="padding:10px 14px;font:600 13px/1.4 ${FONT};color:${BRAND.mid};width:40%;${i ? `border-top:1px solid ${BRAND.border}` : ''}">${esc(l)}</td><td style="padding:10px 14px;font:400 14px/1.4 ${FONT};color:${BRAND.black};${i ? `border-top:1px solid ${BRAND.border}` : ''}">${esc(v)}</td></tr>`).join('')}</table>`;
}
function blockText(b: Block): string {
  if ('p' in b) return b.p;
  if ('note' in b) return b.note;
  if ('button' in b) return `${b.button.label}: ${b.button.url}`;
  return b.rows.map(([l, v]) => `${l}: ${v}`).join('\n');
}

export function renderEmail(e: EmailInput): Rendered {
  const origin = e.site.origin.replace(/\/$/, '');
  const footer = [
    `${BRAND.name}. Door hanger printing and distribution in the Greater Toronto Area.`,
    `Questions? Reply to this email or write to ${e.site.supportEmail}${e.site.phone ? `, or call ${e.site.phone}` : ''}.`
  ];
  const html = `<!doctype html><html lang="en-CA"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>${esc(e.heading)}</title></head>
<body style="margin:0;padding:0;background:${BRAND.cream}">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">${esc(e.preheader)}</div>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:${BRAND.cream}"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background:#ffffff;border-radius:14px;overflow:hidden;border:1px solid ${BRAND.border}">
<tr><td style="background:${BRAND.black};padding:20px 28px"><a href="${safeUrl(origin)}" style="font:800 22px/1 ${FONT};color:#ffffff;text-decoration:none;letter-spacing:-0.02em">Ad<span style="color:${BRAND.blue}">Runners</span></a></td></tr>
<tr><td style="height:4px;background:${BRAND.blue};font-size:0;line-height:0">&nbsp;</td></tr>
<tr><td style="padding:28px 28px 12px"><h1 style="margin:0 0 18px;font:800 ${e.staff ? '20px' : '24px'}/1.25 ${FONT};color:${BRAND.black};letter-spacing:-0.01em">${esc(e.heading)}</h1>
${e.blocks.map(blockHtml).join('\n')}</td></tr>
<tr><td style="padding:18px 28px 24px;background:${BRAND.blueLight}">
${footer.map((f) => `<p style="margin:0 0 6px;font:400 12px/1.5 ${FONT};color:${BRAND.mid}">${esc(f)}</p>`).join('')}
<p style="margin:0;font:400 12px/1.5 ${FONT};color:${BRAND.mid}"><a href="${safeUrl(origin)}" style="color:${BRAND.blueDark}">${esc(origin.replace(/^https?:\/\//, ''))}</a>${e.unsubscribeUrl ? ` &middot; <a href="${safeUrl(e.unsubscribeUrl)}" style="color:${BRAND.blueDark}">Unsubscribe</a>` : ''}${e.site.prefsUrl && !e.staff ? ` &middot; <a href="${safeUrl(e.site.prefsUrl)}" style="color:${BRAND.blueDark}">Email choices</a>` : ''}</p>
</td></tr></table></td></tr></table></body></html>`;
  const text = [e.heading, '', ...e.blocks.map(blockText).flatMap((t) => [t, '']), '--', ...footer, origin, ...(e.unsubscribeUrl ? [`Unsubscribe: ${e.unsubscribeUrl}`] : []), ...(e.site.prefsUrl && !e.staff ? [`Email choices: ${e.site.prefsUrl}`] : [])].join('\n');
  return { html, text };
}
