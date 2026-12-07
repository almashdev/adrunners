import type { Block } from '@/features/mobile/blocks';

// REQ-094: the advertiser guide arrives as HTML made by the kit's guide Markdown (it escapes everything the author typed and
// emits a small fixed set of tags). This reads that markup back into page blocks. Pure code.
const ENT: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'" };
export const plain = (h: string): string => h.replace(/<[^>]+>/g, '').replace(/&(amp|lt|gt|quot|#39);/g, (_, e: string) => ENT[e]!).replace(/\s+/g, ' ').trim();
const all = (h: string, re: RegExp): string[] => Array.from(h.matchAll(re), (m) => m[1]!);

/** One guide section's HTML as blocks (the title is added by the caller). */
export function guideBlocks(html: string): Block[] {
  const out: Block[] = [];
  const re = /<h2 class="gd-h2">(.*?)<\/h2>|<h3 class="gd-h3">(.*?)<\/h3>|<p class="gd-p">(.*?)<\/p>|<ul class="gd-ul">(.*?)<\/ul>|<ol class="gd-ol"[^>]*>(.*?)<\/ol>|<ol class="gd-flow">(.*?)<\/ol>|<aside class="gd-box( gd-box--warn)?">(.*?)<\/aside>|<table class="gd-table">(.*?)<\/table>|<img src="([^"]*)" alt="([^"]*)"[^>]*>/gs;
  for (const m of html.matchAll(re)) {
    if (m[1] !== undefined) out.push({ kind: 'heading', level: 2, text: plain(m[1]) });
    else if (m[2] !== undefined) out.push({ kind: 'heading', level: 3, text: plain(m[2]) });
    else if (m[3] !== undefined) out.push({ kind: 'text', text: plain(m[3]) });
    else if (m[4] !== undefined) out.push({ kind: 'list', style: 'bullets', items: all(m[4], /<li>(.*?)<\/li>/gs).map(plain) });
    else if (m[5] !== undefined) out.push({ kind: 'list', style: 'steps', items: all(m[5], /<div class="gd-t">(.*?)<\/div>/gs).map(plain) });
    else if (m[6] !== undefined) out.push({ kind: 'list', style: 'steps', items: all(m[6], /<li>(.*?)<\/li>/gs).map((li) => plain(li.replace(/<b>\d+<\/b>/, '').replace(/<em>/, ': '))) });
    else if (m[8] !== undefined) out.push({ kind: 'notice', tone: m[7] ? 'warn' : 'ok', text: plain(m[8].replace(/<span class="gd-lbl">(.*?)<\/span>/, '$1: ')) });
    else if (m[9] !== undefined) {
      const head = all(m[9], /<th[^>]*>(.*?)<\/th>/gs).map(plain);
      const rows = all(m[9].replace(/<thead>.*?<\/thead>/s, ''), /<tr>(.*?)<\/tr>/gs).map((r) => all(r, /<td>(.*?)<\/td>/gs).map(plain));
      out.push({ kind: 'table', head: head.length ? head : rows[0]?.map(() => '') ?? [], rows });
    } else if (m[10] !== undefined && /^(https:\/\/|\/(?!\/))/.test(m[10])) out.push({ kind: 'image', src: m[10], alt: plain(m[11] ?? ''), ratio: 4 / 3 });
  }
  return out;
}
