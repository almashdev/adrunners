import { describe, expect, it } from 'vitest';
import { cleanPosts, httpsOnly, postDate } from '@/lib/blog';
import { safeHref, sanitizeHtml } from '@/lib/sanitize-html';

const bad = (html: string) => { const out = sanitizeHtml(html); expect(out, html).not.toMatch(/<script|javascript:|on\w+\s*=|<iframe|<svg|<style|<form|<object|data:text|srcdoc|<base|<meta|<link/i); return out; };

describe('sanitizeHtml (remote article bodies)', () => {
  it('keeps plain article markup', () => {
    expect(sanitizeHtml('<h2>Title</h2><p>Hello <strong>there</strong> &amp; welcome</p><ul><li>One</li></ul>')).toBe('<h2>Title</h2><p>Hello <strong>there</strong> &amp; welcome</p><ul><li>One</li></ul>');
  });
  it('drops scripts and their content', () => {
    expect(bad('<p>a</p><script>alert(1)</script><p>b</p>')).toBe('<p>a</p><p>b</p>');
    bad('<scr<script>x</script>ipt>alert(1)</script>');
    bad('<script src=//evil.example.test/x.js>');
    bad('<SCRIPT\n>alert(1)</SCRIPT\n>');
  });
  it('drops event handlers, styles and unknown attributes', () => {
    expect(bad('<p onclick="alert(1)" style="x" class="y">t</p>')).toBe('<p>t</p>');
    bad('<img src="https://example.test/a.png" onerror="alert(1)">');
    bad('<img src=x onerror=alert(1)>');
    expect(sanitizeHtml('<img src="x" onerror="alert(1)"')).not.toContain('<'); // an unclosed tag becomes plain text
    bad('<svg onload=alert(1)><circle/></svg>');
    bad('<a href="https://example.test" onmouseover=alert(1)>x</a>');
  });
  it('lets links and images point only at safe addresses', () => {
    expect(sanitizeHtml('<a href="https://example.test/a?b=1&c=2">x</a>')).toBe('<a href="https://example.test/a?b=1&amp;c=2" rel="nofollow noopener noreferrer">x</a>');
    for (const h of ['javascript:alert(1)', ' JaVaScRiPt:alert(1)', 'java\tscript:alert(1)', '&#106;avascript:alert(1)', '&#x6A;avascript:alert(1)', 'javascript&colon;alert(1)', 'data:text/html,<script>alert(1)</script>', 'vbscript:x', '//evil.example.test', 'http://plain.example.test']) {
      expect(sanitizeHtml(`<a href="${h}">x</a>`), h).toBe('<a>x</a>');
      expect(safeHref(h, 'link'), h).toBeNull();
    }
    expect(sanitizeHtml('<img src="data:image/svg+xml,<svg onload=alert(1)>">')).not.toContain('<img');
    expect(sanitizeHtml('<img src="https://example.test/p.jpg" alt="A &quot;b&quot;">')).toBe('<img src="https://example.test/p.jpg" alt="A &quot;b&quot;" loading="lazy">');
    expect(safeHref('/contact', 'link')).toBe('/contact');
    expect(safeHref('/contact', 'image')).toBeNull();
  });
  it('drops frames, forms, comments and turns stray brackets into text', () => {
    bad('<iframe src="https://example.test"></iframe><form action="https://example.test"><input name=a></form>');
    bad('<!-- <script>alert(1)</script> --><p>ok</p>');
    bad('<math><mi xlink:href="javascript:alert(1)">x</mi></math>');
    bad('<base href="https://evil.example.test/"><meta http-equiv="refresh" content="0;url=https://evil.example.test">');
    expect(sanitizeHtml('1 < 2 and 3 > 2')).toBe('1 &lt; 2 and 3 &gt; 2');
    expect(sanitizeHtml('<div>x</div><h1>T</h1>')).toBe('<p>x</p><h2>T</h2>');
    expect(sanitizeHtml(null)).toBe('');
  });
  it('output never changes when sanitised again', () => {
    for (const h of ['<p>a<b>b</p>', '<a href="https://example.test/?a=1&b=2">x</a>', 'a & b &lt; c', '<img src="https://example.test/i.png" alt="x">']) expect(sanitizeHtml(sanitizeHtml(h))).toBe(sanitizeHtml(h));
  });
});

describe('blog feed', () => {
  it('keeps only posts with a safe slug and https images', () => {
    const out = cleanPosts<{ slug: string; title: string }>([{ slug: 'good-post', title: 'T', featured_image_url: 'http://x.example.test/a.png' }, { slug: '../admin', title: 'T' }, { slug: 'UPPER', title: 'T' }, { title: 'no slug' }, null]);
    expect(out.map((p) => p.slug)).toEqual(['good-post']);
    expect(out[0]!.featured_image_url).toBeNull();
    expect(httpsOnly('https://example.test/a.png')).toBe('https://example.test/a.png');
    expect(httpsOnly('javascript:alert(1)')).toBeNull();
  });
  it('a bad date is empty text, never a crash', () => { expect(postDate('nope', 'MMM d, yyyy')).toBe(''); expect(postDate('2026-11-13T12:00:00Z', 'yyyy')).toBe('2026'); });
});
