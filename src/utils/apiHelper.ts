/**
 * Safe API client utilities to guard against HTML responses (404/500/504)
 * that cause "SyntaxError: Unexpected token '<', <html><hea... is not valid JSON".
 */

export async function safeFetchJson<T = any>(
  url: string,
  options?: RequestInit,
  fallback?: T
): Promise<{ ok: boolean; data: T | null; error?: string }> {
  try {
    const mergedOptions: RequestInit = { ...(options || {}) };
    if (typeof window !== 'undefined' && url.startsWith('/api/')) {
      const headers = new Headers(mergedOptions.headers || {});
      if (!headers.has('Authorization')) {
        try {
          const token = localStorage.getItem('pulsebeat_token') || '';
          if (token && token !== 'demo_guest_token') {
            headers.set('Authorization', `Bearer ${token}`);
          }
        } catch {}
      }
      mergedOptions.headers = headers;
    }
    const res = await fetch(url, mergedOptions);
    const contentType = res.headers.get('content-type') || '';

    // Check if the response returned an HTML error page or non-JSON
    if (!contentType.includes('application/json')) {
      const textPreview = await res.text().catch(() => '');
      const isHtml = textPreview.trim().startsWith('<') || textPreview.includes('<html');
      const snippet = textPreview.slice(0, 150).replace(/\s+/g, ' ');
      console.warn(`[SafeFetch] ${url} returned non-JSON (${res.status} ${res.statusText}, Content-Type: ${contentType}):`, isHtml ? '[HTML Document]' : snippet);
      return {
        ok: false,
        data: fallback !== undefined ? fallback : null,
        error: `Server responded with ${res.status} (${isHtml ? 'HTML Error Page' : snippet || 'Non-JSON'})`,
      };
    }

    if (!res.ok) {
      const errJson = await res.json().catch(() => null);
      const msg = errJson?.error || errJson?.message || `HTTP ${res.status}: ${res.statusText}`;
      return {
        ok: false,
        data: fallback !== undefined ? fallback : null,
        error: msg,
      };
    }

    const data = await res.json();
    return { ok: true, data };
  } catch (err: any) {
    console.warn(`[SafeFetch] Network or parsing exception for ${url}:`, err.message || err);
    return {
      ok: false,
      data: fallback !== undefined ? fallback : null,
      error: err.message || 'Network request failed',
    };
  }
}

/**
 * Batches a large array of items into chunks to prevent payload too large (413)
 * or gateway timeouts (504) on large libraries (e.g. 250,000 titles).
 */
export async function batchProcess<T, R>(
  items: T[],
  batchSize: number,
  processor: (chunk: T[], chunkIndex: number, totalChunks: number) => Promise<R>,
  onProgress?: (processed: number, total: number) => void
): Promise<R[]> {
  const results: R[] = [];
  const totalChunks = Math.ceil(items.length / batchSize);

  for (let i = 0; i < items.length; i += batchSize) {
    const chunk = items.slice(i, i + batchSize);
    const chunkIndex = Math.floor(i / batchSize);
    const res = await processor(chunk, chunkIndex, totalChunks);
    results.push(res);
    if (onProgress) {
      onProgress(Math.min(i + batchSize, items.length), items.length);
    }
  }

  return results;
}
