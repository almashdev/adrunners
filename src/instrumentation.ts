/** How long each staff page takes to open (0194, kit page-time): its pattern and the time, no person and no number of a record. */
export async function register() {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;
  const { watchPages } = await import('@almash/kit/page-time');
  watchPages({ save: async (rows) => (await import('@/server/db')).rpc('page_time_add', { p: rows }) });
}

// The server's own request errors (0045; reference platform release 50, 4701): kept beside the browser's crashes, one To
// do per error, read by self-healing. Not-found and redirect signals are left out (kit serverErrorRow).
export async function onRequestError(err: unknown, request: { path?: string }) {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;
  const { serverErrorRow } = await import('@almash/kit/client-error');
  const row = serverErrorRow(err, request);
  if (!row) return;
  const { rpc } = await import('@/server/db');
  await rpc('site_error_log', { p: { ...row, path: row.path.replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, '[email]') } }).catch(() => {});
}
