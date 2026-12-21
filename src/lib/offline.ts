/**
 * Keeps the current page and everything it loaded on this device (through public/sw.js), so it opens
 * again with no internet: HR's check-in scanner. `extra` adds addresses the page will need later.
 */
export async function keepForOffline(extra: string[] = []) {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
  try {
    await navigator.serviceWorker.register('/sw.js');
    const sw = (await navigator.serviceWorker.ready).active;
    const urls = [location.pathname, ...extra, ...performance.getEntriesByType('resource').map((e) => e.name)]
      .map((u) => { try { return new URL(u, location.origin); } catch { return null; } })
      .filter((u): u is URL => Boolean(u) && u!.origin === location.origin)
      // API answers are never kept.
      .filter((u) => !u.pathname.startsWith('/api/'))
      .map((u) => u.pathname + u.search);
    sw?.postMessage({ type: 'keep', urls: [...new Set(urls)] });
  } catch { /* the page still works while online */ }
}
