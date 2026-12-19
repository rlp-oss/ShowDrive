/**
 * Escapes HTML special characters for safe interpolation inside print documents
 * or server-rendered email/HTML snippets.
 */
export function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Allows only safe HTTPS URLs or raster base64 data URIs for embedded QR/image assets.
 */
export function isSafeQrImageUrl(url: unknown): boolean {
  if (typeof url !== 'string') return false;
  const trimmed = url.trim();
  return (
    /^https:\/\//i.test(trimmed) ||
    /^data:image\/(png|jpeg|webp);base64,/i.test(trimmed)
  );
}
