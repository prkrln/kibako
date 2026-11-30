export type SiteStatus = 'checking' | 'up' | 'down';

/**
 * Checks whether a target HTTP(S) URL is reachable from the browser.
 * Uses `mode: 'no-cors'` so cross-origin servers without CORS headers
 * still resolve cleanly as opaque responses when online.
 */
export async function checkSiteStatus(url: string, timeoutMs = 6000): Promise<'up' | 'down'> {
  const trimmed = url.trim();
  if (!/^https?:\/\//i.test(trimmed)) {
    return 'down';
  }

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(trimmed, {
      method: 'HEAD',
      mode: 'no-cors',
      cache: 'no-store',
      signal: controller.signal,
    });
    if (res.type === 'opaque') return 'up';
    return res.status < 500 ? 'up' : 'down';
  } catch {
    return 'down';
  } finally {
    window.clearTimeout(timer);
  }
}
