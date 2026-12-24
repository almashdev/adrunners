/** Where a tapped alert goes: `url` in its data (a path on our own site, or our own full address), once per alert. Anything else opens nothing. */
export function alertPath(data: unknown, site: string): { path: string; key: string } | null {
  const d = (data && typeof data === 'object' ? data : {}) as { url?: unknown; tag?: unknown };
  if (typeof d.url !== 'string') return null;
  const path = (d.url.startsWith(`${site}/`) || d.url === site ? d.url.slice(site.length) : d.url).trim().slice(0, 500) || '/';
  if (!path.startsWith('/') || path.startsWith('//') || path.includes('\\')) return null;
  return { path, key: `${typeof d.tag === 'string' ? d.tag : ''}|${path}` };
}
